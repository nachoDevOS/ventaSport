<?php

namespace App\Services;

use App\Exceptions\BusinessException;
use App\Models\Color;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use App\Models\Stock;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * CATÁLOGO: guarda un producto junto con sus variantes (talla + color).
 */
class ProductService
{
    /**
     * Crea o actualiza el producto y deja sus variantes iguales a la lista recibida:
     * actualiza las que tienen id, crea las nuevas y elimina (lógicamente) las que ya no están.
     *
     * @param  array<string, mixed>  $attributes
     * @param  list<array{id?: ?int, size_id?: ?int, color_id?: ?int, sku?: ?string, barcode?: ?string, sale_price: float|string, is_active?: bool}>  $variants
     */
    public function save(?Product $product, array $attributes, array $variants): Product
    {
        return DB::transaction(function () use ($product, $attributes, $variants): Product {
            $product ??= new Product;
            $product->fill($attributes)->save();

            $kept = [];
            foreach ($variants as $row) {
                $kept[] = $this->saveVariant($product, $row)->id;
            }

            $product->variants()->whereKeyNot($kept)->get()->each(function (ProductVariant $variant): void {
                $this->ensureWithoutStock($variant);
                $variant->deleteWithReason('Se quitó del producto');
            });

            return $product;
        });
    }

    /** Elimina el producto y sus variantes. Solo si ninguna sucursal tiene stock. */
    public function delete(Product $product, string $reason): void
    {
        DB::transaction(function () use ($product, $reason): void {
            $product->variants()->get()->each(function (ProductVariant $variant) use ($reason): void {
                $this->ensureWithoutStock($variant);
                $variant->deleteWithReason($reason);
            });
            $product->deleteWithReason($reason);
        });
    }

    /**
     * Productos activos para los buscadores del punto de venta y de compras: cada uno con sus variantes, su precio y
     * su stock en la sucursal.
     * scanned_variant_id: el texto es el código de barras o el SKU exacto de una variante → se agrega directo.
     * $withCost: agrega el costo promedio (solo para compras: el cajero no debe verlo).
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function search(string $search, int $branchId, bool $withCost = false): Collection
    {
        $search = trim($search);
        if ($search === '') {
            return collect();
        }

        return Product::where('is_active', true)
            ->whereHas('variants', fn (Builder $q) => $q->where('is_active', true))
            ->search($search)
            ->with([
                'category:id,name', 'brand:id,name',
                'variants' => fn ($q) => $q->where('is_active', true),
                'variants.size:id,name,sort_order', 'variants.color:id,name,hex',
                'variants.stocks' => fn ($q) => $q->where('branch_id', $branchId),
            ])
            ->orderBy('name')
            ->limit(20)
            ->get()
            ->toBase()
            ->map(function (Product $product) use ($search, $withCost): array {
                $variants = $product->sortedVariants();
                $scanned = $variants->first(fn (ProductVariant $variant) => $variant->barcode === $search || strcasecmp($variant->sku, $search) === 0);

                return [
                    'id' => $product->id,
                    'name' => $product->name,
                    'type' => $product->type,
                    'image' => $product->image,
                    'category' => $product->category?->name,
                    'brand' => $product->brand?->name,
                    'sport' => $product->sport,
                    'team' => $product->team,
                    'gender' => Product::GENDERS[$product->gender] ?? null,
                    'scanned_variant_id' => $scanned?->id,
                    'stock' => (int) $variants->sum(fn (ProductVariant $variant) => $variant->stocks->sum('quantity')),
                    'variants' => $variants->map(fn (ProductVariant $variant) => [
                        'id' => $variant->id,
                        'size' => $variant->size?->name,
                        'size_order' => $variant->size?->sort_order ?? 0,
                        'color' => $variant->color?->name,
                        'hex' => $variant->color?->hex,
                        'sku' => $variant->sku,
                        'barcode' => $variant->barcode,
                        'price' => (float) $variant->sale_price,
                        'stock' => (int) $variant->stocks->sum('quantity'),
                        ...($withCost ? ['cost' => (float) ($variant->stocks->first()?->unit_cost ?? 0)] : []),
                    ]),
                ];
            });
    }

    /** @param  array<string, mixed>  $row */
    private function saveVariant(Product $product, array $row): ProductVariant
    {
        $sizeId = $row['size_id'] ?? null;
        $colorId = $row['color_id'] ?? null;

        // Con id: esa variante de ESTE producto. Sin id: si ya existió con la misma talla y color, se recupera con su historia
        $variant = filled($row['id'] ?? null)
            ? $product->variants()->findOrFail($row['id'])
            : $product->variants()->withTrashed()->where('size_id', $sizeId)->where('color_id', $colorId)->first() ?? new ProductVariant(['product_id' => $product->id]);

        if ($variant->trashed()) {
            $variant->restore();
        }

        $variant->fill([
            'size_id' => $sizeId,
            'color_id' => $colorId,
            'barcode' => $row['barcode'] ?? null,
            'sale_price' => $row['sale_price'],
            'is_active' => $row['is_active'] ?? true,
        ]);
        $variant->sku = filled($row['sku'] ?? null) ? Str::upper(trim($row['sku'])) : ($variant->sku ?: $this->generateSku($product, $sizeId, $colorId));
        $variant->save();

        return $variant;
    }

    /** SKU propio y legible: producto 12, talla M, color rojo → P0012-M-ROJ. Si ya existe, agrega un número. */
    private function generateSku(Product $product, ?int $sizeId, ?int $colorId): string
    {
        $base = collect([
            'P'.str_pad((string) $product->id, 4, '0', STR_PAD_LEFT),
            $sizeId ? $this->code(Size::withTrashed()->find($sizeId)?->name, 6) : null,
            $colorId ? $this->code(Color::withTrashed()->find($colorId)?->name, 3) : null,
        ])->filter()->implode('-');

        $sku = $base;
        for ($number = 2; ProductVariant::withTrashed()->where('sku', $sku)->exists(); $number++) {
            $sku = "{$base}-{$number}";
        }

        return $sku;
    }

    private function code(?string $name, int $length): string
    {
        return Str::substr(preg_replace('/[^A-Z0-9]/', '', Str::upper(Str::ascii((string) $name))), 0, $length);
    }

    private function ensureWithoutStock(ProductVariant $variant): void
    {
        $stock = (int) Stock::where('product_variant_id', $variant->id)->sum('quantity');
        if ($stock > 0) {
            throw new BusinessException("No se puede eliminar {$variant->fullName()}: todavía tiene {$stock} en stock. Puedes desactivarlo.");
        }
    }
}
