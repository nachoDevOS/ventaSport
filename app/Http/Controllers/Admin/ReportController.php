<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SalePayment;
use App\Models\Stock;
use App\Models\StockMovement;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * REPORTES (permiso reportes.ver): ventas, ganancia, productos, tallas, formas de pago, vendedores,
 * inventario valorizado y compras. Todo por rango de fechas y sucursal.
 */
class ReportController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date']]);
        $allowed = $request->user()->allowedBranchIds();
        $from = Carbon::parse($request->input('from') ?: today()->startOfMonth()->toDateString())->startOfDay();
        $to = Carbon::parse($request->input('to') ?: today()->toDateString())->endOfDay();
        $branchId = $request->integer('branch') ?: null;
        abort_if($branchId && ! in_array($branchId, $allowed), 403);
        $branches = $branchId ? [$branchId] : $allowed;

        // Ventas completadas del rango (columnas con "sales." porque abajo se une con otras tablas)
        $completed = fn (Builder $query): Builder => $query
            ->where('sales.status', Sale::COMPLETED)->whereIn('sales.branch_id', $branches)->whereBetween('sales.created_at', [$from, $to]);
        $sales = fn (): Builder => $completed(Sale::query());
        $items = fn (): Builder => $completed(SaleItem::query()->join('sales', 'sales.id', '=', 'sale_items.sale_id'));
        $variants = fn (): Builder => $items()->join('product_variants', 'product_variants.id', '=', 'sale_items.product_variant_id');

        $net = SaleItem::NET_TOTAL_SQL;
        $count = $sales()->count();
        $revenue = round((float) $sales()->sum('sales.total'), 2);
        $cost = round((float) $items()->sum(DB::raw('sale_items.quantity * sale_items.unit_cost')), 2);

        return Inertia::render('admin/reports/index', [
            'filters' => ['from' => $from->toDateString(), 'to' => $to->toDateString(), 'branch' => $branchId],
            'branches' => Branch::whereIn('id', $allowed)->orderBy('name')->get(['id', 'name']),
            'paymentMethods' => config('tienda.payment_methods'),
            'summary' => [
                'sales_count' => $count,
                'units' => (int) $items()->sum('sale_items.quantity'),
                'revenue' => $revenue,
                'cost' => $cost,
                'profit' => round($revenue - $cost, 2),
                'average_ticket' => $count ? round($revenue / $count, 2) : 0,
                'cancelled' => Sale::where('status', Sale::CANCELLED)->whereIn('branch_id', $branches)->whereBetween('created_at', [$from, $to])->count(),
                'discount' => round((float) $sales()->sum('sales.discount'), 2),
                // Pérdida: lo dado de baja (dañado / perdido) en el rango, valorizado al costo
                'write_offs' => round((float) StockMovement::where('type', 'baja')->whereIn('branch_id', $branches)
                    ->whereBetween('created_at', [$from, $to])->sum(DB::raw('-quantity * unit_cost')), 2),
            ],
            'byDay' => $sales()
                ->selectRaw('DATE(sales.created_at) as day, COUNT(*) as count, SUM(sales.total) as total')
                ->groupBy('day')->orderBy('day')->toBase()->get()
                ->map(fn (object $row) => ['day' => substr((string) $row->day, 0, 10), 'count' => (int) $row->count, 'total' => round((float) $row->total, 2)]),
            'byMethod' => $completed(SalePayment::query()->join('sales', 'sales.id', '=', 'sale_payments.sale_id'))
                ->selectRaw('sale_payments.method, SUM(sale_payments.amount) as total')
                ->groupBy('sale_payments.method')->toBase()->get()
                ->map(fn (object $row) => ['method' => $row->method, 'total' => round((float) $row->total, 2)]),
            'topProducts' => $variants()
                ->join('products', 'products.id', '=', 'product_variants.product_id')
                ->selectRaw("products.id, products.name, SUM(sale_items.quantity) as units, SUM({$net}) as revenue, SUM({$net} - sale_items.quantity * sale_items.unit_cost) as profit")
                ->groupBy('products.id', 'products.name')->orderByDesc('revenue')->limit(15)->toBase()->get()
                ->map(fn (object $row) => [
                    'id' => (int) $row->id, 'name' => $row->name, 'units' => (int) $row->units,
                    'revenue' => round((float) $row->revenue, 2), 'profit' => round((float) $row->profit, 2),
                ]),
            // Qué tallas salen más: sirve para saber qué reponer
            'bySize' => $variants()
                ->join('sizes', 'sizes.id', '=', 'product_variants.size_id')
                ->selectRaw('sizes.name, SUM(sale_items.quantity) as units')
                ->groupBy('sizes.name')->orderByDesc('units')->limit(12)->toBase()->get()
                ->map(fn (object $row) => ['name' => $row->name, 'units' => (int) $row->units]),
            'bySeller' => $this->totals($sales()->join('users', 'users.id', '=', 'sales.registerUser_id'), 'users.name', 'sales.total'),
            'byBranch' => $this->totals($sales()->join('branches', 'branches.id', '=', 'sales.branch_id'), 'branches.name', 'sales.total'),
            'inventory' => Stock::query()
                ->join('branches', 'branches.id', '=', 'stocks.branch_id')
                ->whereIn('stocks.branch_id', $branches)->where('stocks.quantity', '>', 0)
                ->selectRaw('branches.name, SUM(stocks.quantity) as units, SUM(stocks.quantity * stocks.unit_cost) as value')
                ->groupBy('branches.name')->orderBy('branches.name')->toBase()->get()
                ->map(fn (object $row) => ['name' => $row->name, 'units' => (int) $row->units, 'value' => round((float) $row->value, 2)]),
            'purchases' => $this->totals(
                Purchase::query()->join('suppliers', 'suppliers.id', '=', 'purchases.supplier_id')
                    ->where('purchases.status', 'registrada')->whereIn('purchases.branch_id', $branches)
                    ->whereDate('purchases.purchased_at', '>=', $from->toDateString())->whereDate('purchases.purchased_at', '<=', $to->toDateString()),
                'suppliers.name',
                'purchases.total',
            ),
        ]);
    }

    /**
     * Cantidad y total agrupados por un nombre, de mayor a menor.
     *
     * @return Collection<int, array{name: string, count: int, total: float}>
     */
    private function totals(Builder $query, string $nameColumn, string $totalColumn): Collection
    {
        return $query->selectRaw("{$nameColumn} as name, COUNT(*) as count, SUM({$totalColumn}) as total")
            ->groupBy($nameColumn)->orderByDesc('total')->toBase()->get()
            ->map(fn (object $row) => ['name' => $row->name, 'count' => (int) $row->count, 'total' => round((float) $row->total, 2)]);
    }
}
