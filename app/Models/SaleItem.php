<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Ítem de una venta. Guarda el precio y el costo del momento: si después cambian, la venta no cambia.
 */
class SaleItem extends Model
{
    use Auditable;

    /** Lo que entró por el ítem: su total menos la parte del descuento general que le toca (según su total). */
    public const NET_TOTAL_SQL = 'sale_items.total - CASE WHEN sales.subtotal > 0 THEN sales.discount * 1.0 * sale_items.total / sales.subtotal ELSE 0 END';

    protected $fillable = ['sale_id', 'product_variant_id', 'quantity', 'unit_price', 'total', 'unit_cost'];

    protected function casts(): array
    {
        return ['quantity' => 'integer', 'unit_price' => 'decimal:2', 'total' => 'decimal:2', 'unit_cost' => 'decimal:4'];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id')->withTrashed();
    }
}
