<?php

namespace App\Services;

use App\Models\Role;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SalePayment;
use App\Models\Stock;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * NÚMEROS DEL DASHBOARD. Cada método arma un bloque, y DashboardController decide quién lo ve según sus permisos.
 * Una venta cuenta solo si está completada: las anuladas no suman, igual que en Reportes.
 */
class DashboardMetrics
{
    /** Días que se pueden elegir en el filtro de período. */
    public const PERIODS = [7, 30, 90];

    /** Cuántos productos se listan en cada bloque. */
    private const TOP_PRODUCTS = 7;

    private const LIST_LIMIT = 5;

    /** Categorías con nombre en la torta: las demás se suman en "Otras". */
    private const TOP_CATEGORIES = 5;

    /** Ventas en el listado en vivo. */
    private const RECENT_SALES = 6;

    /**
     * Ventas del período, comparadas con el período anterior de igual largo (permiso reportes.ver).
     *
     * @param  array<int, int>  $branches
     * @return array<string, mixed>
     */
    public function sales(array $branches, int $days): array
    {
        $from = today()->subDays($days - 1);
        $to = now();
        $previousFrom = $from->copy()->subDays($days);
        $previousTo = $from->copy()->subSecond();

        $period = $this->completedSales($branches, $from, $to);
        $count = (clone $period)->count();
        $revenue = round((float) (clone $period)->sum('sales.total'), 2);
        $cost = $this->soldCost($branches, $from, $to);
        $previousRevenue = (float) $this->completedSales($branches, $previousFrom, $previousTo)->sum('sales.total');

        // Hoy se compara con ayer hasta esta misma hora: si no, la mañana siempre pierde contra un día completo
        $today = $this->completedSales($branches, today(), $to);
        $yesterdayRevenue = (float) $this->completedSales($branches, today()->subDay(), now()->subDay())->sum('sales.total');
        $todayRevenue = round((float) (clone $today)->sum('sales.total'), 2);

        return [
            'summary' => [
                'today' => $todayRevenue,
                'today_count' => (clone $today)->count(),
                'today_trend' => $this->percentChange($todayRevenue, $yesterdayRevenue),
                'revenue' => $revenue,
                'revenue_trend' => $this->percentChange($revenue, $previousRevenue),
                'count' => $count,
                'profit' => round($revenue - $cost, 2),
                'margin' => $revenue > 0 ? round((($revenue - $cost) / $revenue) * 100, 1) : null,
                'average_ticket' => $count ? round($revenue / $count, 2) : 0,
                'cancelled' => Sale::where('status', 'anulada')->whereIn('branch_id', $branches)->whereBetween('created_at', [$from, $to])->count(),
            ],
            'daily' => $this->dailySales($period, $days, $this->dailyCost($branches, $from, $to)),
            'hours' => $this->salesByHour($period),
            'topProducts' => $this->topProducts($branches, $from, $to),
            'payments' => $this->paymentMethods($branches, $from, $to),
            'categories' => $this->salesByCategory($branches, $from, $to),
            'recentSales' => $this->recentSales($branches),
            'branches' => count($branches) > 1 ? $this->salesByBranch($period) : [],
        ];
    }

    /**
     * Lo que pide atención en el stock (permiso inventario.ver).
     *
     * @param  array<int, int>  $branches
     * @return array<string, mixed>
     */
    public function inventory(array $branches): array
    {
        return [
            'value' => round((float) Stock::whereIn('branch_id', $branches)->sum(DB::raw('quantity * unit_cost')), 2),
            'lowStock' => $this->lowStock($branches),
        ];
    }

    /**
     * Ventas de hoy de un vendedor: lo único del negocio que ve quien no tiene reportes.ver.
     *
     * @param  array<int, int>  $branches
     * @return array{count: int, total: float}
     */
    public function salesOfSeller(User $user, array $branches): array
    {
        $sales = $this->completedSales($branches, today(), now())->where('sales.registerUser_id', $user->id);

        return ['count' => (clone $sales)->count(), 'total' => round((float) (clone $sales)->sum('sales.total'), 2)];
    }

    /**
     * Cuentas del sistema (permiso usuarios.ver).
     *
     * @return array<string, mixed>
     */
    public function users(): array
    {
        $startOfMonth = now()->startOfMonth();
        $startOfLastMonth = now()->subMonthNoOverflow()->startOfMonth();
        $newThisMonth = User::where('created_at', '>=', $startOfMonth)->count();
        $newLastMonth = User::whereBetween('created_at', [$startOfLastMonth, $startOfMonth])->count();

        // Se cuenta en PHP (countBy) para que funcione igual en SQLite, MySQL o PostgreSQL
        $registrations = User::where('created_at', '>=', now()->subMonths(11)->startOfMonth())
            ->pluck('created_at')
            ->countBy(fn (Carbon $date) => $date->format('Y-m'));

        return [
            'stats' => [
                'total' => User::count(),
                'active' => User::where('is_active', true)->count(),
                'verified' => User::whereNotNull('email_verified_at')->count(),
                'newThisMonth' => $newThisMonth,
                'growth' => $this->percentChange($newThisMonth, $newLastMonth),
                'onlineToday' => User::where('last_login_at', '>=', now()->startOfDay())->count(),
            ],
            // Los 12 meses, aunque alguno tenga 0 registros, para que el gráfico no tenga huecos
            'monthly' => collect(range(11, 0))->map(function (int $ago) use ($registrations) {
                $month = now()->subMonthsNoOverflow($ago);

                return [
                    'month' => ucfirst($month->locale('es')->translatedFormat('M')),
                    'total' => $registrations->get($month->format('Y-m'), 0),
                ];
            })->values(),
            'roles' => Role::withCount('users')->orderByDesc('users_count')->get()
                ->map(fn (Role $role) => ['role' => $role->name, 'total' => $role->users_count]),
            // Solo las columnas necesarias: nunca enviar datos sensibles (como la contraseña) al navegador
            'recentUsers' => User::with('roles')->latest()->take(6)->get(['id', 'name', 'email', 'is_active', 'created_at']),
        ];
    }

    /**
     * @param  array<int, int>  $branches
     * @return Builder<Sale>
     */
    private function completedSales(array $branches, Carbon $from, Carbon $to): Builder
    {
        return Sale::where('sales.status', 'completada')->whereIn('sales.branch_id', $branches)->whereBetween('sales.created_at', [$from, $to]);
    }

    /**
     * @param  array<int, int>  $branches
     * @return Builder<SaleItem>
     */
    private function soldItems(array $branches, Carbon $from, Carbon $to): Builder
    {
        return SaleItem::query()
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->where('sales.status', 'completada')
            ->whereIn('sales.branch_id', $branches)
            ->whereBetween('sales.created_at', [$from, $to]);
    }

    /** @param  array<int, int>  $branches */
    private function soldCost(array $branches, Carbon $from, Carbon $to): float
    {
        return round((float) $this->soldItems($branches, $from, $to)->sum(DB::raw('sale_items.quantity * sale_items.unit_cost')), 2);
    }

    /** Variación en %. null = no hay con qué comparar. */
    private function percentChange(float $current, float $previous): ?float
    {
        return $previous > 0 ? round((($current - $previous) / $previous) * 100, 1) : null;
    }

    /**
     * Todos los días del período, también los que no tuvieron ventas: así se ve el ritmo real del negocio.
     *
     * @param  Builder<Sale>  $sales
     * @param  Collection<string, float>  $costByDay
     * @return Collection<int, array{day: string, total: float, profit: float, count: int}>
     */
    private function dailySales(Builder $sales, int $days, Collection $costByDay): Collection
    {
        $byDay = (clone $sales)
            ->selectRaw('DATE(sales.created_at) as day, COUNT(*) as count, SUM(sales.total) as total')
            ->groupBy('day')->toBase()->get()
            ->keyBy(fn (object $row) => substr((string) $row->day, 0, 10));

        return collect(range($days - 1, 0))->map(function (int $ago) use ($byDay, $costByDay) {
            $day = today()->subDays($ago)->toDateString();
            $total = round((float) ($byDay[$day]->total ?? 0), 2);

            return [
                'day' => $day,
                'total' => $total,
                'profit' => round($total - ($costByDay[$day] ?? 0), 2),
                'count' => (int) ($byDay[$day]->count ?? 0),
            ];
        })->values();
    }

    /**
     * Costo de lo vendido cada día ("Y-m-d" => monto), para la línea de ganancia.
     *
     * @param  array<int, int>  $branches
     * @return Collection<string, float>
     */
    private function dailyCost(array $branches, Carbon $from, Carbon $to): Collection
    {
        return $this->soldItems($branches, $from, $to)
            ->selectRaw('DATE(sales.created_at) as day, SUM(sale_items.quantity * sale_items.unit_cost) as cost')
            ->groupBy('day')->toBase()->get()
            ->mapWithKeys(fn (object $row) => [substr((string) $row->day, 0, 10) => (float) $row->cost]);
    }

    /**
     * Cuántas ventas hubo en cada día de la semana (1 = lunes) y hora. Se cuenta en PHP porque
     * extraer la hora se escribe distinto en SQLite, MySQL y PostgreSQL.
     *
     * @param  Builder<Sale>  $sales
     * @return Collection<int, array{weekday: int, hour: int, count: int}>
     */
    private function salesByHour(Builder $sales): Collection
    {
        return (clone $sales)->toBase()->pluck('sales.created_at')
            ->countBy(fn (string $moment) => Carbon::parse($moment)->format('N-G'))
            ->map(function (int $count, string $slot) {
                [$weekday, $hour] = explode('-', $slot);

                return ['weekday' => (int) $weekday, 'hour' => (int) $hour, 'count' => $count];
            })->values();
    }

    /**
     * @param  array<int, int>  $branches
     * @return Collection<int, array{id: int, name: string, units: int, revenue: float}>
     */
    private function topProducts(array $branches, Carbon $from, Carbon $to): Collection
    {
        return $this->soldItems($branches, $from, $to)
            ->join('product_variants', 'product_variants.id', '=', 'sale_items.product_variant_id')
            ->join('products', 'products.id', '=', 'product_variants.product_id')
            ->selectRaw('products.id, products.name, SUM(sale_items.quantity) as units, SUM('.SaleItem::NET_TOTAL_SQL.') as revenue')
            ->groupBy('products.id', 'products.name')
            ->orderByDesc('revenue')->limit(self::TOP_PRODUCTS)->toBase()->get()
            ->map(fn (object $row) => [
                'id' => (int) $row->id,
                'name' => $row->name,
                'units' => (int) $row->units,
                'revenue' => round((float) $row->revenue, 2),
            ]);
    }

    /**
     * @param  array<int, int>  $branches
     * @return Collection<int, array{method: string, label: string, total: float}>
     */
    private function paymentMethods(array $branches, Carbon $from, Carbon $to): Collection
    {
        $labels = config('tienda.payment_methods');

        return SalePayment::query()
            ->join('sales', 'sales.id', '=', 'sale_payments.sale_id')
            ->where('sales.status', 'completada')->whereIn('sales.branch_id', $branches)->whereBetween('sales.created_at', [$from, $to])
            ->selectRaw('sale_payments.method, SUM(sale_payments.amount) as total')
            ->groupBy('sale_payments.method')->orderByDesc('total')->toBase()->get()
            ->map(fn (object $row) => [
                'method' => $row->method,
                'label' => $labels[$row->method] ?? $row->method,
                'total' => round((float) $row->total, 2),
            ]);
    }

    /**
     * Ventas por categoría: las más fuertes con nombre y el resto junto, para que la torta se pueda leer.
     *
     * @param  array<int, int>  $branches
     * @return Collection<int, array{name: string, total: float}>
     */
    private function salesByCategory(array $branches, Carbon $from, Carbon $to): Collection
    {
        $rows = $this->soldItems($branches, $from, $to)
            ->join('product_variants', 'product_variants.id', '=', 'sale_items.product_variant_id')
            ->join('products', 'products.id', '=', 'product_variants.product_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->selectRaw('categories.name, SUM('.SaleItem::NET_TOTAL_SQL.') as total')
            ->groupBy('categories.name')->orderByDesc('total')->toBase()->get()
            ->map(fn (object $row) => ['name' => $row->name ?? 'Sin categoría', 'total' => round((float) $row->total, 2)]);

        $others = round($rows->slice(self::TOP_CATEGORIES)->sum('total'), 2);

        return $rows->take(self::TOP_CATEGORIES)
            ->when($others > 0, fn (Collection $top) => $top->push(['name' => 'Otras', 'total' => $others]))
            ->values();
    }

    /**
     * Últimas ventas, sin importar el período elegido: es lo que está pasando ahora.
     *
     * @param  array<int, int>  $branches
     * @return Collection<int, array{id: int, number: ?string, total: float, branch: string, seller: ?string, created_at: string}>
     */
    private function recentSales(array $branches): Collection
    {
        return Sale::where('sales.status', 'completada')->whereIn('sales.branch_id', $branches)
            ->join('branches', 'branches.id', '=', 'sales.branch_id')
            ->leftJoin('users', 'users.id', '=', 'sales.registerUser_id')
            ->orderByDesc('sales.id')->limit(self::RECENT_SALES)
            ->get(['sales.id', 'sales.number', 'sales.total', 'sales.created_at', 'branches.name as branch', 'users.name as seller'])
            ->map(fn (Sale $sale) => [
                'id' => $sale->id,
                'number' => $sale->number,
                'total' => (float) $sale->total,
                'branch' => $sale->getAttribute('branch'),
                'seller' => $sale->getAttribute('seller'),
                'created_at' => $sale->created_at->toIso8601String(),
            ]);
    }

    /**
     * @param  Builder<Sale>  $sales
     * @return Collection<int, array{name: string, count: int, total: float}>
     */
    private function salesByBranch(Builder $sales): Collection
    {
        return (clone $sales)
            ->join('branches', 'branches.id', '=', 'sales.branch_id')
            ->selectRaw('branches.name, COUNT(*) as count, SUM(sales.total) as total')
            ->groupBy('branches.name')->orderByDesc('total')->toBase()->get()
            ->map(fn (object $row) => ['name' => $row->name, 'count' => (int) $row->count, 'total' => round((float) $row->total, 2)]);
    }

    /**
     * Tallas y colores que llegaron a su stock mínimo, sucursal por sucursal: 100 en una no cubren la falta en otra.
     * Solo cuenta donde la variante ya tuvo stock, para no avisar de lo que esa sucursal nunca trabajó.
     *
     * @param  array<int, int>  $branches
     * @return array{count: int, items: Collection<int, array<string, mixed>>}
     */
    private function lowStock(array $branches): array
    {
        $low = Stock::query()
            ->join('product_variants', 'product_variants.id', '=', 'stocks.product_variant_id')
            ->join('products', 'products.id', '=', 'product_variants.product_id')
            ->whereIn('stocks.branch_id', $branches)
            ->where('products.min_stock', '>', 0)->where('products.is_active', true)->where('product_variants.is_active', true)
            ->whereNull('products.deleted_at')->whereNull('product_variants.deleted_at')
            ->whereColumn('stocks.quantity', '<=', 'products.min_stock');

        return [
            'count' => (clone $low)->count(),
            'items' => $low->with('variant.product', 'variant.size', 'variant.color', 'branch:id,name')
                ->select('stocks.*', 'products.min_stock')
                ->orderByRaw('stocks.quantity * 1.0 / products.min_stock')->orderBy('stocks.id')
                ->limit(self::LIST_LIMIT)->get()->toBase()
                ->map(fn (Stock $stock) => [
                    'id' => $stock->product_variant_id,
                    'branch_id' => $stock->branch_id,
                    'name' => $stock->variant->fullName(),
                    'branch' => $stock->branch->name,
                    'stock' => $stock->quantity,
                    'min_stock' => (int) $stock->getAttribute('min_stock'),
                ]),
        ];
    }
}
