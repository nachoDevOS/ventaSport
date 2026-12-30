<?php

namespace App\Services;

use App\Exceptions\BusinessException;
use App\Models\CashSession;
use App\Models\Customer;
use App\Models\ProductVariant;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * PUNTO DE VENTA.
 *
 *   1. Los precios salen SIEMPRE del catálogo: lo que mande el navegador no cuenta.
 *   2. Subtotal (suma de los ítems) − descuento general = total.
 *   3. Se paga en efectivo, por QR o mixto (las dos). El cambio solo sale del efectivo.
 *   4. El stock sale de la sucursal de la caja. Si algo falla, no se guarda nada (transacción).
 */
class SaleService
{
    public function __construct(private InventoryService $inventory, private CashService $cash) {}

    /**
     * @param  array{items: list<array{product_variant_id: int, quantity: int}>,
     *     payments: list<array{method: string, amount: float|string, reference?: ?string}>,
     *     customer_code?: ?string, customer_name?: ?string, customer_document?: ?string,
     *     discount?: float|string|null, discount_reason?: ?string}  $data
     */
    public function create(CashSession $session, User $user, array $data): Sale
    {
        if ($session->user_id !== $user->id) {
            throw new BusinessException('Solo puedes vender en tu propio turno de caja.');
        }

        return DB::transaction(function () use ($session, $user, $data): Sale {
            // Bloquea el turno: una venta no puede entrar mientras se está cerrando la caja
            $session = CashSession::whereKey($session->id)->lockForUpdate()->firstOrFail();
            $this->cash->ensureOpen($session);

            $lines = $this->lines($data['items']);
            $subtotal = round($lines->sum('total'), 2);
            $discount = round((float) ($data['discount'] ?? 0), 2);
            $this->checkDiscount($discount, $data['discount_reason'] ?? null, $subtotal, $user);
            $total = round($subtotal - $discount, 2);

            ['payments' => $payments, 'cash' => $cash, 'change' => $change] = $this->settle($data['payments'] ?? [], $total);

            $customer = filled($data['customer_code'] ?? null) ? Customer::where('code', $data['customer_code'])->first() : null;

            $sale = Sale::create([
                'branch_id' => $session->branch_id,
                'cash_session_id' => $session->id,
                'customer_id' => $customer?->id,
                'customer_name' => $customer?->full_name ?? (trim((string) ($data['customer_name'] ?? '')) ?: 'S/N'),
                'customer_document' => $customer?->document ?? ($data['customer_document'] ?? null),
                'subtotal' => $subtotal,
                'discount' => $discount,
                'discount_reason' => $discount > 0 ? trim((string) $data['discount_reason']) : null,
                'total' => $total,
                'cash_received' => $cash,
                'change' => $change,
                'status' => Sale::COMPLETED,
            ]);

            $cost = 0;
            foreach ($lines as $line) {
                $movement = $this->inventory->decrease($line['variant'], $session->branch_id, $line['quantity'], 'venta', $sale);
                $sale->items()->create([
                    'product_variant_id' => $line['variant']->id,
                    'quantity' => $line['quantity'],
                    'unit_price' => $line['unit_price'],
                    'total' => $line['total'],
                    'unit_cost' => $movement->unit_cost,
                ]);
                $cost += $line['quantity'] * (float) $movement->unit_cost;
            }

            // El costo recién se sabe con el stock ya bloqueado: si el descuento lo rompe, se deshace todo
            if ($discount > 0 && $total < round($cost, 2) && ! $user->can('ventas.aprobar')) {
                throw new BusinessException('Con ese descuento la venta queda por debajo del costo. Necesitas el permiso para aprobarlo.');
            }

            foreach ($payments as $payment) {
                $sale->payments()->create($payment);
            }

            return $sale;
        });
    }

    /** Anula la venta: el stock vuelve a su sucursal. Solo mientras su turno de caja siga abierto. */
    public function cancel(Sale $sale, string $reason, User $user): Sale
    {
        return DB::transaction(function () use ($sale, $reason, $user): Sale {
            $sale = Sale::whereKey($sale->id)->lockForUpdate()->firstOrFail();
            // El turno también se bloquea: no puede cerrarse a la mitad de la anulación
            $session = CashSession::whereKey($sale->cash_session_id)->lockForUpdate()->firstOrFail();

            if ($sale->status !== Sale::COMPLETED) {
                throw new BusinessException("La venta {$sale->number} ya está anulada.");
            }
            if (! $session->isOpen()) {
                throw new BusinessException('No se puede anular: el turno de caja de esta venta ya se cerró.');
            }

            foreach ($sale->items()->with('variant')->orderBy('product_variant_id')->get() as $item) {
                $this->inventory->increase($item->variant, $sale->branch_id, $item->quantity, 'anulacion_venta', (float) $item->unit_cost, $sale, $reason);
            }

            $sale->forceFill([
                'status' => Sale::CANCELLED,
                'cancelled_at' => now(),
                'cancelUser_id' => $user->id,
                'cancel_reason' => $reason,
            ])->save();

            // Si ese efectivo ya se gastó, no hay de dónde devolverlo
            if ($this->cash->expectedCash($session) < 0) {
                throw new BusinessException('No se puede anular: ya no hay suficiente efectivo en la caja para devolver el dinero.');
            }

            return $sale;
        });
    }

    /**
     * Arma los ítems con el precio del catálogo. Si una variante llega dos veces, se juntan.
     * Van en orden de variante para que dos ventas a la vez no se traben entre sí.
     *
     * @param  list<array{product_variant_id: int, quantity: int}>  $items
     * @return Collection<int, array{variant: ProductVariant, quantity: int, unit_price: float, total: float}>
     */
    private function lines(array $items): Collection
    {
        $quantities = collect($items)->groupBy('product_variant_id')->map(fn (Collection $rows) => (int) $rows->sum('quantity'))->sortKeys();

        if ($quantities->isEmpty()) {
            throw new BusinessException('Agrega al menos un producto.');
        }

        $variants = ProductVariant::with('product', 'size', 'color')->findMany($quantities->keys())->keyBy('id');

        return $quantities->map(function (int $quantity, int $variantId) use ($variants): array {
            $variant = $variants->get($variantId);
            if (! $variant || $variant->product->trashed()) {
                throw new BusinessException('Uno de los productos ya no está en el catálogo.');
            }
            if (! $variant->is_active || ! $variant->product->is_active) {
                throw new BusinessException("{$variant->fullName()} está desactivado.");
            }
            $price = (float) $variant->sale_price;

            return ['variant' => $variant, 'quantity' => $quantity, 'unit_price' => $price, 'total' => round($price * $quantity, 2)];
        })->values();
    }

    /** El descuento general necesita permiso, motivo y no pasar del tope (config/tienda.php). */
    private function checkDiscount(float $discount, ?string $reason, float $subtotal, User $user): void
    {
        if ($discount < 0) {
            throw new BusinessException('El descuento no puede ser negativo.');
        }
        if ($discount === 0.0) {
            return;
        }
        if (! $user->can('ventas.descontar')) {
            throw new BusinessException('No tienes permiso para dar descuentos.');
        }
        if (blank($reason)) {
            throw new BusinessException('Indica el motivo del descuento.');
        }
        $limit = (float) config('tienda.discount_limit');
        $max = round($subtotal * $limit / 100, 2);
        if ($discount > $max) {
            throw new BusinessException("El descuento no puede pasar del {$limit}% (Bs ".number_format($max, 2).').');
        }
    }

    /**
     * Revisa que los pagos cubran el total y calcula el cambio.
     * En "payments" el efectivo ya va sin el cambio: es lo que quedó en la caja.
     *
     * @param  list<array{method: string, amount: float|string, reference?: ?string}>  $rows
     * @return array{payments: list<array{method: string, amount: float, reference: ?string}>, cash: float, change: float}
     */
    private function settle(array $rows, float $total): array
    {
        $payments = collect($rows)
            ->groupBy('method')
            ->map(fn (Collection $group, string $method) => [
                'method' => $method,
                'amount' => round($group->sum(fn (array $row) => (float) $row['amount']), 2),
                'reference' => $group->pluck('reference')->filter()->first(),
            ]);

        $cash = $payments->get('efectivo')['amount'] ?? 0.0;
        $qr = $payments->get('qr')['amount'] ?? 0.0;
        $paid = round($cash + $qr, 2);

        if ($paid < $total) {
            throw new BusinessException('El pago no alcanza: faltan Bs '.number_format($total - $paid, 2).'.');
        }
        if ($qr > $total) {
            throw new BusinessException('El pago por QR no puede superar el total: el cambio solo se da en efectivo.');
        }
        $change = round($paid - $total, 2);

        return [
            'payments' => $payments
                ->map(fn (array $payment) => $payment['method'] === 'efectivo' ? ['amount' => round($payment['amount'] - $change, 2)] + $payment : $payment)
                ->filter(fn (array $payment) => $payment['amount'] > 0)
                ->values()->all(),
            'cash' => $cash,
            'change' => $change,
        ];
    }
}
