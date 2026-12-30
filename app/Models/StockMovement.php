<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/**
 * KARDEX: un movimiento de stock. Nunca se edita; cada entrada o salida es una fila nueva.
 */
class StockMovement extends Model
{
    use Auditable;

    /** Tipos de movimiento y su nombre en pantalla. */
    public const TYPES = [
        'compra' => 'Compra',
        'venta' => 'Venta',
        'ajuste_entrada' => 'Ajuste (entrada)',
        'ajuste_salida' => 'Ajuste (salida)',
        'baja' => 'Baja (dañado / perdido)',
        'traspaso_salida' => 'Traspaso enviado',
        'traspaso_entrada' => 'Traspaso recibido',
        'anulacion_compra' => 'Anulación de compra',
        'anulacion_venta' => 'Anulación de venta',
    ];

    /** Los que se registran a mano desde Inventario. */
    public const MANUAL_TYPES = ['ajuste_entrada', 'ajuste_salida', 'baja'];

    protected $fillable = [
        'product_variant_id', 'branch_id', 'type', 'quantity', 'unit_cost', 'balance', 'reference_type', 'reference_id', 'note',
    ];

    protected function casts(): array
    {
        return ['quantity' => 'integer', 'balance' => 'integer', 'unit_cost' => 'decimal:4'];
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id')->withTrashed();
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class)->withTrashed();
    }

    /** Venta o compra que originó el movimiento. */
    public function reference(): MorphTo
    {
        return $this->morphTo();
    }
}
