<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CashMovement;
use App\Models\CashRegister;
use App\Models\CashSession;
use App\Services\CashService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * CAJA sin corte de billetes: se abre y se cierra con un monto general.
 * Permisos: caja.ver (mi caja e historial propio) · caja.operar (abrir, movimientos, cerrar)
 *           caja.aprobar (ver todos los turnos y aprobar diferencias) · caja.editar (registrar cajas)
 */
class CashController extends Controller
{
    public function __construct(private CashService $cash) {}

    /** GET /admin/cash — mi turno: formulario de apertura, o resumen + movimientos + cierre. */
    public function index(Request $request): Response
    {
        $user = $request->user();
        $session = $this->cash->currentSession($user)?->load('cashRegister:id,name', 'branch:id,name', 'movements');

        return Inertia::render('admin/cash/index', [
            'session' => $session,
            'summary' => $session ? $this->cash->summaryFor($session, $user) : null,
            'differenceLimit' => (float) config('tienda.cash_difference_limit'),
            'registers' => $session ? [] : CashRegister::with('branch:id,name')
                ->where('is_active', true)
                ->whereIn('branch_id', $user->allowedBranchIds())
                ->whereDoesntHave('sessions', fn (Builder $q) => $q->where('status', CashSession::OPEN))
                ->orderBy('name')
                ->get(['id', 'name', 'branch_id']),
            'movementTypes' => CashMovement::TYPES,
            'movementMethods' => CashMovement::METHODS,
            'paymentMethods' => config('tienda.payment_methods'),
            'lastClosed' => $session ? null : CashSession::where('user_id', $user->id)->whereNotNull('closed_at')->latest('closed_at')->first(),
        ]);
    }

    public function open(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'cash_register_id' => ['required', Rule::exists('cash_registers', 'id')->whereNull('deleted_at')],
            'amount' => ['required', 'numeric', 'min:0', 'max:9999999'],
        ], [], ['cash_register_id' => 'caja', 'amount' => 'monto inicial']);

        $session = $this->cash->open(CashRegister::findOrFail($data['cash_register_id']), $request->user(), (float) $data['amount']);
        $message = 'Caja abierta con Bs '.number_format((float) $session->opening_amount, 2).'.';

        // Con la caja abierta, quien puede vender pasa directo al punto de venta.
        return $request->user()->can('ventas.crear')
            ? to_route('admin.pos')->with('success', $message)
            : to_route('admin.cash.index')->with('success', $message);
    }

    public function movement(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'type' => ['required', Rule::in(array_keys(CashMovement::TYPES))],
            'method' => ['nullable', Rule::in(array_keys(CashMovement::METHODS))],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'reason' => ['required', 'string', 'max:255'],
        ], [], ['amount' => 'monto', 'reason' => 'motivo', 'method' => 'forma de pago']);

        $session = $this->currentOrFail($request);
        $method = $data['method'] ?? 'efectivo';
        $this->cash->addMovement($session, $data['type'], (float) $data['amount'], $data['reason'], $method);

        return back()->with('success', CashMovement::TYPES[$data['type']].($method === 'qr' ? ' por QR' : ' en efectivo').' registrado.');
    }

    public function close(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'note' => ['nullable', 'string', 'max:255'],
        ], [], ['amount' => 'efectivo en caja', 'note' => 'observación']);

        $session = $this->cash->close($this->currentOrFail($request), (float) $data['amount'], $data['note'] ?? null);

        return to_route('admin.cash.sessions.show', $session)->with(
            $session->status === CashSession::PENDING ? 'error' : 'success',
            $session->status === CashSession::PENDING
                ? 'Caja cerrada con una diferencia de Bs '.number_format((float) $session->difference, 2).'. Queda pendiente de revisión.'
                : 'Caja cerrada correctamente.',
        );
    }

    /** GET /admin/cash/sessions — historial de turnos (los propios; con caja.aprobar, todos). */
    public function sessions(Request $request): Response
    {
        $user = $request->user();
        $filters = $request->only(['status', 'per_page']);

        $sessions = CashSession::with('cashRegister:id,name', 'branch:id,name', 'user:id,name')
            ->when(! $user->can('caja.aprobar'), fn (Builder $q) => $q->where('user_id', $user->id))
            ->when($user->can('caja.aprobar'), fn (Builder $q) => $q->whereIn('branch_id', $user->allowedBranchIds()))
            ->when($filters['status'] ?? null, fn (Builder $q, $s) => $q->where('status', $s))
            ->latest('opened_at')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return Inertia::render('admin/cash/sessions', ['sessions' => $sessions, 'filters' => $filters]);
    }

    /** GET /admin/cash/sessions/{session} — detalle: montos, movimientos y ventas. */
    public function show(Request $request, CashSession $session): Response
    {
        $this->authorizeView($request, $session);

        return Inertia::render('admin/cash/show', [
            'session' => $session->load('cashRegister:id,name', 'branch:id,name', 'user:id,name', 'reviewedBy:id,name', 'movements'),
            'summary' => $this->cash->summaryFor($session, $request->user()),
            'sales' => $session->sales()->with('payments')->latest('id')->get(['id', 'number', 'total', 'status', 'customer_name', 'created_at']),
            'paymentMethods' => config('tienda.payment_methods'),
            'movementTypes' => CashMovement::TYPES,
            'movementMethods' => CashMovement::METHODS,
            'canApprove' => $session->status === CashSession::PENDING && $request->user()->can('caja.aprobar') && $session->user_id !== $request->user()->id,
        ]);
    }

    public function approve(Request $request, CashSession $session): RedirectResponse
    {
        abort_unless(in_array($session->branch_id, $request->user()->allowedBranchIds()), 403);
        $data = $request->validate(['note' => ['nullable', 'string', 'max:255']]);

        $this->cash->approve($session, $request->user(), $data['note'] ?? null);

        return back()->with('success', 'Cierre de caja aprobado.');
    }

    private function currentOrFail(Request $request): CashSession
    {
        $session = $this->cash->currentSession($request->user());
        abort_unless($session, 404, 'No tienes una caja abierta.');

        return $session;
    }

    private function authorizeView(Request $request, CashSession $session): void
    {
        $user = $request->user();
        $own = $session->user_id === $user->id;
        abort_unless($own || ($user->can('caja.aprobar') && in_array($session->branch_id, $user->allowedBranchIds())), 403);
    }
}
