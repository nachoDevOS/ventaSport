<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\ProductVariant;
use App\Models\Stock;
use App\Models\StockMovement;
use App\Services\InventoryService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * INVENTARIO: stock por talla y color en cada sucursal, kardex, ajustes y traspasos.
 * Permisos: inventario.ver · inventario.ajustar (inventario inicial, correcciones, bajas y traspasos)
 */
class InventoryController extends Controller
{
    public function __construct(private InventoryService $inventory) {}

    /** GET /admin/inventory?branch= — una fila por variante, con su stock en la sucursal elegida. */
    public function index(Request $request): Response
    {
        $branches = Branch::whereIn('id', $request->user()->allowedBranchIds())->orderBy('name')->get(['id', 'name']);
        $branchId = $request->integer('branch') ?: $branches->first()?->id;
        abort_unless($branches->isEmpty() || $branches->contains('id', $branchId), 403);

        $filters = $request->only(['search', 'level', 'per_page']) + ['branch' => (string) $branchId];

        $variants = $this->variantsWithStock($branchId)
            ->with('product:id,name,type,image,category_id,brand_id,min_stock', 'product.category:id,name', 'product.brand:id,name', 'size:id,name', 'color:id,name,hex')
            ->tap(fn (Builder $q) => $this->applySearch($q, $filters['search'] ?? null))
            ->when($filters['level'] ?? null, fn (Builder $q, string $level) => $this->applyLevel($q, $level))
            ->orderBy('products.name')->orderBy('product_variants.id')
            ->paginate($this->perPage($request, 15))
            ->withQueryString();

        return Inertia::render('admin/inventory/index', [
            'variants' => $variants,
            'filters' => $filters,
            'branches' => $branches,
            // Un traspaso puede ir a cualquier sucursal activa, aunque el usuario trabaje en una sola
            'destinations' => Branch::where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'movementTypes' => collect(StockMovement::TYPES)->only(StockMovement::MANUAL_TYPES),
            'totals' => [
                'units' => (int) Stock::where('branch_id', $branchId)->sum('quantity'),
                'value' => round((float) Stock::where('branch_id', $branchId)->sum(DB::raw('quantity * unit_cost')), 2),
                'low' => $this->applyLevel($this->variantsWithStock($branchId), 'low')->count(),
                'out' => $this->applyLevel($this->variantsWithStock($branchId), 'out')->count(),
            ],
        ]);
    }

    /** GET /admin/inventory/{variant}?branch= — kardex de una variante en una sucursal, lo más reciente primero. */
    public function show(Request $request, ProductVariant $variant): Response
    {
        $branches = Branch::whereIn('id', $request->user()->allowedBranchIds())->orderBy('name')->get(['id', 'name']);
        $branchId = $request->integer('branch') ?: $branches->first()?->id;
        abort_unless($branches->contains('id', $branchId), 403);
        $stock = Stock::where('product_variant_id', $variant->id)->where('branch_id', $branchId)->first();

        return Inertia::render('admin/inventory/show', [
            'variant' => $variant->load('product:id,name,type,image,min_stock', 'size:id,name', 'color:id,name,hex'),
            'branches' => $branches,
            'branchId' => $branchId,
            'stock' => ['quantity' => $stock?->quantity ?? 0, 'unit_cost' => (float) ($stock?->unit_cost ?? 0)],
            'movements' => StockMovement::with('registeredBy:id,name', 'reference')
                ->where('product_variant_id', $variant->id)->where('branch_id', $branchId)
                ->latest('id')
                ->paginate($this->perPage($request, 15))
                ->withQueryString()
                ->through(fn (StockMovement $movement) => [
                    ...$movement->only('id', 'type', 'quantity', 'balance', 'note', 'created_at'),
                    'unit_cost' => (float) $movement->unit_cost,
                    'type_label' => StockMovement::TYPES[$movement->type] ?? $movement->type,
                    'user' => $movement->registeredBy?->name,
                    // Número de la venta o compra que lo originó (V-000012)
                    'document' => $movement->reference?->getAttribute('number'),
                ]),
        ]);
    }

    /** POST /admin/inventory/adjust — inventario inicial, corrección o baja de una variante. */
    public function adjust(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'product_variant_id' => ['required', Rule::exists('product_variants', 'id')->whereNull('deleted_at')],
            'branch_id' => ['required', Rule::in($request->user()->allowedBranchIds())],
            'type' => ['required', Rule::in(StockMovement::MANUAL_TYPES)],
            'quantity' => ['required', 'integer', 'min:1', 'max:99999'],
            // Solo para entradas. Vacío = entra al costo promedio actual
            'unit_cost' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'note' => ['required', 'string', 'max:255'],
        ], [], ['branch_id' => 'sucursal', 'type' => 'tipo', 'quantity' => 'cantidad', 'unit_cost' => 'costo', 'note' => 'motivo']);

        $variant = ProductVariant::findOrFail($data['product_variant_id']);

        if ($data['type'] === 'ajuste_entrada') {
            $this->inventory->increase($variant, (int) $data['branch_id'], (int) $data['quantity'], $data['type'], isset($data['unit_cost']) ? (float) $data['unit_cost'] : null, null, $data['note']);
        } else {
            $this->inventory->decrease($variant, (int) $data['branch_id'], (int) $data['quantity'], $data['type'], null, $data['note']);
        }

        return back()->with('success', "Stock de {$variant->fullName()} actualizado.");
    }

    /** POST /admin/inventory/transfer — mueve unidades de una sucursal a otra en el momento. */
    public function transfer(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'product_variant_id' => ['required', Rule::exists('product_variants', 'id')->whereNull('deleted_at')],
            'branch_id' => ['required', Rule::in($request->user()->allowedBranchIds())],
            'to_branch_id' => ['required', 'different:branch_id', Rule::exists('branches', 'id')->whereNull('deleted_at')->where('is_active', true)],
            'quantity' => ['required', 'integer', 'min:1', 'max:99999'],
            'note' => ['nullable', 'string', 'max:150'],
        ], [], ['branch_id' => 'sucursal de origen', 'to_branch_id' => 'sucursal de destino', 'quantity' => 'cantidad', 'note' => 'nota']);

        $variant = ProductVariant::findOrFail($data['product_variant_id']);
        $to = Branch::findOrFail($data['to_branch_id']);
        $this->inventory->transfer($variant, Branch::findOrFail($data['branch_id']), $to, (int) $data['quantity'], $data['note'] ?? null);

        return back()->with('success', "{$data['quantity']} de {$variant->fullName()} traspasadas a {$to->name}.");
    }

    /**
     * Variantes de productos vigentes con "stock" y "unit_cost" de la sucursal (0 si nunca tuvo).
     *
     * @return Builder<ProductVariant>
     */
    private function variantsWithStock(?int $branchId): Builder
    {
        return ProductVariant::query()
            ->join('products', 'products.id', '=', 'product_variants.product_id')
            ->whereNull('products.deleted_at')
            ->leftJoin('stocks', fn ($join) => $join->on('stocks.product_variant_id', '=', 'product_variants.id')->where('stocks.branch_id', '=', $branchId))
            ->select('product_variants.*')
            ->selectRaw('COALESCE(stocks.quantity, 0) as stock, COALESCE(stocks.unit_cost, 0) as unit_cost');
    }

    /** low = llegó al mínimo pero todavía queda · out = tuvo stock y se acabó · available = hay. */
    private function applyLevel(Builder $query, string $level): Builder
    {
        return match ($level) {
            'low' => $query->where('stocks.quantity', '>', 0)->whereColumn('stocks.quantity', '<=', 'products.min_stock'),
            'out' => $query->where('stocks.quantity', 0),
            'available' => $query->where('stocks.quantity', '>', 0),
            default => $query,
        };
    }

    /** Cada palabra puede coincidir con el producto o con la variante: "camiseta m" trae solo la talla M. */
    private function applySearch(Builder $query, ?string $search): void
    {
        foreach (preg_split('/\s+/', trim((string) $search), -1, PREG_SPLIT_NO_EMPTY) as $term) {
            $like = '%'.addcslashes($term, '%_\\').'%';
            $query->where(fn (Builder $q) => $q
                ->where('products.name', 'like', $like)
                ->orWhere('products.team', 'like', $like)
                ->orWhereHas('product.brand', fn (Builder $b) => $b->where('name', 'like', $like))
                ->orWhere(fn (Builder $v) => $v->matchingTerm($term)));
        }
    }
}
