<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * VARIANTE de un producto: una talla y un color, con su precio, su SKU y su código de barras.
 * Es lo que se compra, se cuenta y se vende.
 */
class ProductVariant extends Model
{
    use Auditable, HasFactory;

    protected $fillable = ['product_id', 'size_id', 'color_id', 'sku', 'barcode', 'sale_price', 'is_active'];

    protected function casts(): array
    {
        return ['sale_price' => 'decimal:2', 'is_active' => 'boolean'];
    }

    /** withTrashed: los documentos viejos siguen mostrando el producto aunque se haya eliminado. */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function size(): BelongsTo
    {
        return $this->belongsTo(Size::class)->withTrashed();
    }

    public function color(): BelongsTo
    {
        return $this->belongsTo(Color::class)->withTrashed();
    }

    public function stocks(): HasMany
    {
        return $this->hasMany(Stock::class);
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    /** Clave de la combinación talla + color, para comparar variantes de un mismo producto. */
    public static function optionKey(int|string|null $sizeId, int|string|null $colorId): string
    {
        return (int) $sizeId.'-'.(int) $colorId;
    }

    /** Talla y color juntos: "M / Rojo". Vacío si el producto no tiene ninguno. */
    public function optionsLabel(): string
    {
        return collect([$this->size?->name, $this->color?->name])->filter()->implode(' / ');
    }

    /** Nombre completo: "Camiseta titular 2026 · M / Rojo". */
    public function fullName(): string
    {
        return collect([$this->product->name, $this->optionsLabel()])->filter()->implode(' · ');
    }

    /** Variantes cuyo SKU, código de barras, talla o color coinciden con la palabra. */
    public function scopeMatchingTerm(Builder $query, string $term): void
    {
        $escaped = addcslashes($term, '%_\\');
        $query->where(fn (Builder $q) => $q
            ->where('sku', 'like', "%{$escaped}%")
            ->orWhere('barcode', $term)
            ->orWhereHas('size', fn (Builder $s) => $s->where('name', $term))
            ->orWhereHas('color', fn (Builder $c) => $c->where('name', 'like', "{$escaped}%")));
    }
}
