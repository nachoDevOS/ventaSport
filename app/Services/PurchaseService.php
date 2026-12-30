<?php

namespace App\Services;

use App\Exceptions\BusinessException;
use App\Models\ProductVariant;
use App\Models\Purchase;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * COMPRAS: registrar la mercadería que llega (sube el stock y promedia el costo) y anular.
 */
class PurchaseService
{
    public function __construct(private InventoryService $inventory) {}

    /**
     * @param  array{branch_id: int, supplier_id: int, invoice_number?: ?string, purchased_at: string, note?: ?string,
     *     items: list<array{product_variant_id: int, quantity: int, unit_cost: float|string}>}  $data
     */
    public function create(array $data): Purchase
    {
        return DB::transaction(function () use ($data): Purchase {
            $purchase = Purchase::create([
                'branch_id' => $data['branch_id'],
                'supplier_id' => $data['supplier_id'],
                'invoice_number' => $data['invoice_number'] ?? null,
                'purchased_at' => $data['purchased_at'],
                'note' => $data['note'] ?? null,
                'total' => 0,
                'status' => 'registrada',
            ]);

            $total = 0;

            // Siempre en orden de variante: dos operaciones a la vez no se traban entre sí
            foreach (collect($data['items'])->sortBy('product_variant_id') as $row) {
                $variant = ProductVariant::with('product', 'size', 'color')->findOrFail($row['product_variant_id']);
                $quantity = (int) $row['quantity'];
                $unitCost = round((float) $row['unit_cost'], 4);
                $subtotal = round($quantity * $unitCost, 2);

                $this->inventory->increase($variant, $purchase->branch_id, $quantity, 'compra', $unitCost, $purchase);
                $purchase->items()->create([
                    'product_variant_id' => $variant->id,
                    'quantity' => $quantity,
                    'unit_cost' => $unitCost,
                    'subtotal' => $subtotal,
                ]);
                $total += $subtotal;
            }

            $purchase->update(['total' => round($total, 2)]);

            return $purchase;
        });
    }

    /**
     * Anula la compra: saca del stock lo que entró. Solo si la sucursal todavía tiene esas unidades.
     */
    public function cancel(Purchase $purchase, string $reason, User $user): Purchase
    {
        return DB::transaction(function () use ($purchase, $reason, $user): Purchase {
            $purchase = Purchase::whereKey($purchase->id)->lockForUpdate()->firstOrFail();

            if ($purchase->status !== 'registrada') {
                throw new BusinessException("La compra {$purchase->number} ya está anulada.");
            }

            foreach ($purchase->items()->with('variant.product', 'variant.size', 'variant.color')->orderBy('product_variant_id')->get() as $item) {
                if ($this->inventory->stock($item->product_variant_id, $purchase->branch_id) < $item->quantity) {
                    throw new BusinessException("No se puede anular: ya salieron unidades de {$item->variant->fullName()}.");
                }
                $this->inventory->revertPurchase($item->variant, $purchase->branch_id, $item->quantity, (float) $item->unit_cost, $purchase, $reason);
            }

            $purchase->forceFill([
                'status' => 'anulada',
                'cancelled_at' => now(),
                'cancelUser_id' => $user->id,
                'cancel_reason' => $reason,
            ])->save();

            return $purchase;
        });
    }
}
