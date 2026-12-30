<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;

/**
 * PRODUCTO: el modelo que se vende (ej: "Camiseta titular 2026" o "Balón N.º 5").
 * El precio, el código y el stock están en sus VARIANTES (talla + color). Un accesorio sin talla ni color tiene una sola.
 */
class Product extends Model
{
    use Auditable, HasFactory;

    /** Tipos de producto: la tienda vende uniformes y accesorios. */
    public const TYPES = [
        'uniforme' => 'Uniforme',
        'accesorio' => 'Accesorio',
    ];

    public const GENDERS = [
        'unisex' => 'Unisex',
        'hombre' => 'Hombre',
        'mujer' => 'Mujer',
        'nino' => 'Niños',
    ];

    protected $fillable = [
        'name', 'type', 'category_id', 'brand_id', 'sport', 'team', 'gender', 'description', 'image', 'min_stock', 'is_active',
    ];

    /**
     * Campos calculados que recibe React.
     *
     * @var list<string>
     */
    protected $appends = ['image_thumb'];

    protected function casts(): array
    {
        return ['min_stock' => 'integer', 'is_active' => 'boolean'];
    }

    /** Ruta de la versión recortada 300x300 que StorageController guarda junto a la imagen normal. */
    protected function imageThumb(): Attribute
    {
        return Attribute::get(fn () => $this->image ? preg_replace('/\.avif$/', '-cropped.webp', $this->image) : null);
    }

    /** Categoría, marca, tallas y colores se muestran aunque después se eliminen del catálogo. */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class)->withTrashed();
    }

    public function brand(): BelongsTo
    {
        return $this->belongsTo(Brand::class)->withTrashed();
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    /**
     * Variantes ordenadas por color y después por talla (S, M, L…). Necesita variants.size y variants.color cargados.
     *
     * @return Collection<int, ProductVariant>
     */
    public function sortedVariants(): Collection
    {
        return $this->variants
            ->sortBy(fn (ProductVariant $variant) => sprintf('%-60s|%05d|%010d', $variant->color?->name, $variant->size?->sort_order, $variant->id))
            ->values();
    }

    /**
     * Busca por nombre, equipo, deporte, categoría, marca, talla, color, SKU o código de barras.
     * Cada palabra puede estar en un campo distinto: "camiseta roja m" encuentra la camiseta con esa variante.
     */
    public function scopeSearch(Builder $query, ?string $search): void
    {
        foreach (preg_split('/\s+/', trim((string) $search), -1, PREG_SPLIT_NO_EMPTY) as $term) {
            $like = '%'.addcslashes($term, '%_\\').'%';
            $query->where(fn (Builder $q) => $q
                ->where('products.name', 'like', $like)
                ->orWhere('products.team', 'like', $like)
                ->orWhere('products.sport', 'like', $like)
                ->orWhereHas('category', fn (Builder $c) => $c->where('name', 'like', $like))
                ->orWhereHas('brand', fn (Builder $b) => $b->where('name', 'like', $like))
                ->orWhereHas('variants', fn (Builder $v) => $v->matchingTerm($term)));
        }
    }
}
