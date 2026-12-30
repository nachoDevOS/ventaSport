<?php

namespace App\Services;

use App\Exceptions\BusinessException;
use App\Models\Branch;
use App\Models\ProductVariant;
use App\Models\Stock;
use App\Models\StockMovement;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * INVENTARIO: la ÚNICA forma de cambiar el stock.
 * Cada entrada o salida cambia el stock de la variante en la sucursal y deja su movimiento en el kardex (stock_movements).
 *   increase() → entra mercadería: suma al stock y promedia el costo con lo que ya había.
 *   decrease() → sale mercadería: resta del stock. Falla si no alcanza. El costo promedio no cambia.
 *   transfer() → sale de una sucursal y entra a otra con el mismo costo.
 * Llamarlo dentro de DB::transaction() cuando es parte de una operación más grande (venta, compra).
 */
class InventoryService
{
    /** Stock de una variante en una sucursal. */
    public function stock(int $variantId, int $branchId): int
    {
        return (int) Stock::where('product_variant_id', $variantId)->where('branch_id', $branchId)->value('quantity');
    }

    /**
     * ENTRADA. $unitCost null = entra al costo promedio actual (ej: un conteo que encontró unidades de más).
     */
    public function increase(ProductVariant $variant, int $branchId, int $quantity, string $type, ?float $unitCost = null, ?Model $reference = null, ?string $note = null): StockMovement
    {
        $this->ensurePositive($quantity);

        return DB::transaction(function () use ($variant, $branchId, $quantity, $type, $unitCost, $reference, $note): StockMovement {
            $stock = $this->lock($variant->id, $branchId);
            $cost = $unitCost ?? (float) $stock->unit_cost;
            $total = $stock->quantity + $quantity;

            $stock->update([
                'unit_cost' => round(($stock->quantity * (float) $stock->unit_cost + $quantity * $cost) / $total, 4),
                'quantity' => $total,
            ]);

            return $this->record($stock, $quantity, $cost, $type, $reference, $note);
        });
    }

    /** SALIDA. Falla si la sucursal no tiene suficiente. */
    public function decrease(ProductVariant $variant, int $branchId, int $quantity, string $type, ?Model $reference = null, ?string $note = null): StockMovement
    {
        $this->ensurePositive($quantity);

        return DB::transaction(function () use ($variant, $branchId, $quantity, $type, $reference, $note): StockMovement {
            $stock = $this->lock($variant->id, $branchId);
            $this->ensureEnough($variant, $stock, $quantity);
            $stock->update(['quantity' => $stock->quantity - $quantity]);

            return $this->record($stock, -$quantity, (float) $stock->unit_cost, $type, $reference, $note);
        });
    }

    /** Se anula una compra: salen sus unidades y su costo deja de contar en el promedio. */
    public function revertPurchase(ProductVariant $variant, int $branchId, int $quantity, float $unitCost, Model $purchase, string $note): StockMovement
    {
        $this->ensurePositive($quantity);

        return DB::transaction(function () use ($variant, $branchId, $quantity, $unitCost, $purchase, $note): StockMovement {
            $stock = $this->lock($variant->id, $branchId);
            $this->ensureEnough($variant, $stock, $quantity);
            $remaining = $stock->quantity - $quantity;
            $value = $stock->quantity * (float) $stock->unit_cost - $quantity * $unitCost;

            $stock->update([
                // Si ya no queda nada (o el valor no da), se conserva el último promedio
                'unit_cost' => $remaining > 0 && $value > 0 ? round($value / $remaining, 4) : $stock->unit_cost,
                'quantity' => $remaining,
            ]);

            return $this->record($stock, -$quantity, $unitCost, 'anulacion_compra', $purchase, $note);
        });
    }

    /** TRASPASO inmediato entre sucursales: las unidades llegan con el costo que tenían en el origen. */
    public function transfer(ProductVariant $variant, Branch $from, Branch $to, int $quantity, ?string $note = null): void
    {
        if ($from->is($to)) {
            throw new BusinessException('Elige una sucursal de destino distinta.');
        }

        DB::transaction(function () use ($variant, $from, $to, $quantity, $note): void {
            // Las dos filas se bloquean siempre en el mismo orden: dos traspasos cruzados no se traban entre sí
            collect([$from->id, $to->id])->sort()->each(fn (int $branchId) => $this->lock($variant->id, $branchId));

            $sent = $this->decrease($variant, $from->id, $quantity, 'traspaso_salida', null, collect(["A {$to->name}", $note])->filter()->implode(': '));
            $this->increase($variant, $to->id, $quantity, 'traspaso_entrada', (float) $sent->unit_cost, null, collect(["De {$from->name}", $note])->filter()->implode(': '));
        });
    }

    private function ensurePositive(int $quantity): void
    {
        if ($quantity <= 0) {
            throw new BusinessException('La cantidad debe ser mayor a cero.');
        }
    }

    private function ensureEnough(ProductVariant $variant, Stock $stock, int $quantity): void
    {
        if ($stock->quantity < $quantity) {
            throw new BusinessException("Stock insuficiente de {$variant->fullName()}: hay {$stock->quantity} y se piden {$quantity}.");
        }
    }

    /** Lee el stock bloqueando la fila (la crea si no existe): dos ventas a la vez no pueden sacar la misma unidad. */
    private function lock(int $variantId, int $branchId): Stock
    {
        $keys = ['product_variant_id' => $variantId, 'branch_id' => $branchId];
        Stock::firstOrCreate($keys, ['quantity' => 0, 'unit_cost' => 0]);

        return Stock::where($keys)->lockForUpdate()->firstOrFail();
    }

    private function record(Stock $stock, int $quantity, float $unitCost, string $type, ?Model $reference, ?string $note): StockMovement
    {
        return StockMovement::create([
            'product_variant_id' => $stock->product_variant_id,
            'branch_id' => $stock->branch_id,
            'type' => $type,
            'quantity' => $quantity,
            'unit_cost' => $unitCost,
            'balance' => $stock->quantity,
            'reference_type' => $reference?->getMorphClass(),
            'reference_id' => $reference?->getKey(),
            'note' => $note,
        ]);
    }
}
