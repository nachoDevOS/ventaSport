<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaleRequest;
use App\Models\Branch;
use App\Models\Sale;
use App\Services\CashService;
use App\Services\ProductService;
use App\Services\SaleService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * VENTAS y PUNTO DE VENTA.
 * Permisos: ventas.ver · ventas.crear (necesita caja abierta) · ventas.anular
 */
class SaleController extends Controller
{
    public function __construct(private SaleService $sales, private CashService $cash) {}

    /** GET /admin/sales — lista con filtros. Las anuladas solo salen si se piden. */
    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'branch', 'status', 'method', 'from', 'to', 'per_page']);
        $allowed = $request->user()->allowedBranchIds();

        $sales = Sale::with($this->detailRelations())
            ->whereIn('branch_id', $allowed)
            ->when($filters['search'] ?? null, fn (Builder $q, $s) => $q->where(fn (Builder $w) => $w
                ->where('number', 'like', "%{$s}%")
                ->orWhere('customer_name', 'like', "%{$s}%")
                ->orWhere('customer_document', 'like', "{$s}%")))
            ->when($filters['branch'] ?? null, fn (Builder $q, $b) => $q->where('branch_id', $b))
            ->when(
                $filters['status'] ?? null,
                fn (Builder $q, $s) => $q->where('status', $s),
                fn (Builder $q) => $q->where('status', '!=', Sale::CANCELLED),
            )
            ->when($filters['method'] ?? null, fn (Builder $q, $m) => match ($m) {
                'mixto' => $q->has('payments', '>', 1),
                default => $q->has('payments', '=', 1)->whereRelation('payments', 'method', $m),
            })
            ->when($filters['from'] ?? null, fn (Builder $q, $d) => $q->whereDate('created_at', '>=', $d))
            ->when($filters['to'] ?? null, fn (Builder $q, $d) => $q->whereDate('created_at', '<=', $d))
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return Inertia::render('admin/sales/index', [
            'sales' => $sales,
            'filters' => $filters,
            'branches' => Branch::whereIn('id', $allowed)->orderBy('name')->get(['id', 'name']),
            'paymentMethods' => config('tienda.payment_methods'),
        ]);
    }

    /** GET /admin/pos — pantalla de venta. Sin caja abierta manda a abrirla. */
    public function pos(Request $request): Response|RedirectResponse
    {
        $session = $this->cash->currentSession($request->user());
        if (! $session) {
            return to_route('admin.cash.index')->with('info', 'Para vender, primero abre tu caja.');
        }

        return Inertia::render('admin/sales/pos', [
            'session' => $session->load('cashRegister:id,name', 'branch:id,name'),
            'paymentMethods' => config('tienda.payment_methods'),
            'discountLimit' => (float) config('tienda.discount_limit'),
        ]);
    }

    /**
     * GET /admin/pos/search?q= — productos para el punto de venta (JSON).
     * Cada producto trae sus variantes (talla y color) con su precio y el stock de la sucursal de mi caja.
     */
    public function search(Request $request, ProductService $products): JsonResponse
    {
        $session = $this->cash->currentSession($request->user());
        abort_unless($session, 403);

        return response()->json($products->search((string) $request->query('q'), $session->branch_id));
    }

    /** POST /admin/sales — cobra el carrito. */
    public function store(SaleRequest $request): RedirectResponse
    {
        $session = $this->cash->currentSession($request->user());
        if (! $session) {
            return to_route('admin.cash.index')->with('info', 'Para vender, primero abre tu caja.');
        }

        $sale = $this->sales->create($session, $request->user(), $request->validated());

        return to_route('admin.pos')->with('sale', [
            ...$sale->only('id', 'number', 'total', 'change'),
            'customer_name' => $sale->customer_name === 'S/N' ? null : $sale->customer_name,
            'payment_labels' => $sale->payments()->pluck('method')
                ->map(fn (string $method) => config("tienda.payment_methods.{$method}"))->all(),
        ]);
    }

    /** GET /admin/sales/{sale} — la venta y su ticket. */
    public function show(Request $request, Sale $sale): Response
    {
        abort_unless(in_array($sale->branch_id, $request->user()->allowedBranchIds()), 403);

        return Inertia::render('admin/sales/show', [
            'sale' => $sale->load($this->detailRelations()),
            'paymentMethods' => config('tienda.payment_methods'),
        ]);
    }

    /** POST /admin/sales/{sale}/cancel — anula la venta con su motivo. */
    public function cancel(Request $request, Sale $sale): RedirectResponse
    {
        abort_unless(in_array($sale->branch_id, $request->user()->allowedBranchIds()), 403);
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']], [], ['reason' => 'motivo']);

        $this->sales->cancel($sale, $data['reason'], $request->user());

        return back()->with('success', "Venta {$sale->number} anulada. El stock volvió a la sucursal.");
    }

    /**
     * Lo que muestra una venta: su página, el ticket y el detalle desplegable de la lista.
     *
     * @return list<string>
     */
    private function detailRelations(): array
    {
        return [
            'branch:id,name,address,phone', 'registeredBy:id,name', 'cancelledBy:id,name', 'payments',
            'cashSession:id,status,cash_register_id', 'cashSession.cashRegister:id,name',
            'items.variant.product:id,name,type,image,brand_id', 'items.variant.product.brand:id,name',
            'items.variant.size:id,name', 'items.variant.color:id,name,hex',
        ];
    }
}
