<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Purchase;
use App\Models\Supplier;
use App\Services\PurchaseService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * COMPRAS: ingreso de mercadería por talla y color. Sube el stock y promedia el costo.
 * Permisos: compras.ver · compras.crear · compras.anular
 */
class PurchaseController extends Controller
{
    public function __construct(private PurchaseService $purchases) {}

    /** GET /admin/purchases — lista con filtros y los números del mes. */
    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'branch', 'status', 'per_page']);
        $allowed = $request->user()->allowedBranchIds();
        $start = today()->startOfMonth();
        $month = fn () => Purchase::whereIn('branch_id', $allowed)->where('status', 'registrada')->where('purchased_at', '>=', $start->toDateString());

        return Inertia::render('admin/purchases/index', [
            'purchases' => Purchase::with('branch:id,name', 'supplier:id,name')
                ->withCount('items')->withSum('items as units', 'quantity')
                ->whereIn('branch_id', $allowed)
                ->when($filters['search'] ?? null, fn (Builder $q, $s) => $q->where(fn (Builder $w) => $w
                    ->where('number', 'like', "%{$s}%")
                    ->orWhere('invoice_number', 'like', "%{$s}%")
                    ->orWhereHas('supplier', fn (Builder $p) => $p->where('name', 'like', "%{$s}%"))))
                ->when($filters['branch'] ?? null, fn (Builder $q, $b) => $q->where('branch_id', $b))
                ->when($filters['status'] ?? null, fn (Builder $q, $s) => $q->where('status', $s))
                ->latest('purchased_at')->latest('id')
                ->paginate($this->perPage($request))
                ->withQueryString(),
            'filters' => $filters,
            'branches' => Branch::whereIn('id', $allowed)->orderBy('name')->get(['id', 'name']),
            'month' => ['total' => round((float) $month()->sum('total'), 2), 'count' => $month()->count()],
        ]);
    }

    public function create(Request $request): Response
    {
        return Inertia::render('admin/purchases/create', [
            'branches' => Branch::whereIn('id', $request->user()->allowedBranchIds())->orderBy('name')->get(['id', 'name']),
            'suppliers' => Supplier::where('is_active', true)->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'branch_id' => ['required', Rule::in($request->user()->allowedBranchIds())],
            'supplier_id' => ['required', Rule::exists('suppliers', 'id')->whereNull('deleted_at')],
            'invoice_number' => ['nullable', 'string', 'max:50'],
            'purchased_at' => ['required', 'date', 'before_or_equal:today'],
            'note' => ['nullable', 'string', 'max:255'],
            'items' => ['required', 'array', 'min:1', 'max:500'],
            'items.*.product_variant_id' => ['required', 'integer', 'distinct', Rule::exists('product_variants', 'id')->whereNull('deleted_at')],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:99999'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0', 'max:9999999'],
        ], [
            'items.*.product_variant_id.distinct' => 'Esta talla y color ya está en la lista: sube la cantidad en su fila.',
        ], [
            'branch_id' => 'sucursal',
            'supplier_id' => 'proveedor',
            'invoice_number' => 'factura',
            'purchased_at' => 'fecha de compra',
            'items' => 'productos',
            'items.*.quantity' => 'cantidad',
            'items.*.unit_cost' => 'costo',
        ]);

        $purchase = $this->purchases->create($data);

        return to_route('admin.purchases.show', $purchase)->with('success', "Compra {$purchase->number} registrada. El stock ya está disponible.");
    }

    public function show(Request $request, Purchase $purchase): Response
    {
        abort_unless(in_array($purchase->branch_id, $request->user()->allowedBranchIds()), 403);

        return Inertia::render('admin/purchases/show', [
            'purchase' => $purchase->load([
                'branch:id,name', 'supplier:id,name,nit,phone', 'registeredBy:id,name', 'cancelledBy:id,name',
                'items.variant.product:id,name,type,image', 'items.variant.size:id,name', 'items.variant.color:id,name,hex',
            ]),
        ]);
    }

    public function cancel(Request $request, Purchase $purchase): RedirectResponse
    {
        abort_unless(in_array($purchase->branch_id, $request->user()->allowedBranchIds()), 403);
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']], [], ['reason' => 'motivo']);

        $this->purchases->cancel($purchase, $data['reason'], $request->user());

        return back()->with('success', "Compra {$purchase->number} anulada. El stock se descontó.");
    }
}
