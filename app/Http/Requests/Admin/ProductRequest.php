<?php

namespace App\Http\Requests\Admin;

use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Validación del formulario de producto (crear y editar) con sus variantes.
 * El permiso lo revisa la ruta (routes/admin.php).
 */
class ProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $catalog = fn (string $table) => Rule::exists($table, 'id')->whereNull('deleted_at');

        return [
            'name' => ['required', 'string', 'max:255'],
            'type' => ['required', Rule::in(array_keys(Product::TYPES))],
            'category_id' => ['nullable', $catalog('categories')],
            'brand_id' => ['nullable', $catalog('brands')],
            'sport' => ['nullable', 'string', 'max:60'],
            'team' => ['nullable', 'string', 'max:80'],
            'gender' => ['required', Rule::in(array_keys(Product::GENDERS))],
            'description' => ['nullable', 'string', 'max:2000'],
            'min_stock' => ['required', 'integer', 'min:0', 'max:99999'],
            'is_active' => ['boolean'],
            'image' => ['nullable', 'image', 'mimes:jpeg,jpg,png,bmp,webp,gif,avif', 'max:5120'],
            'remove_image' => ['nullable', 'boolean'],
            'variants' => ['required', 'array', 'min:1', 'max:200'],
            'variants.*.id' => ['nullable', 'integer'],
            'variants.*.size_id' => ['nullable', 'integer', Rule::exists('sizes', 'id')],
            'variants.*.color_id' => ['nullable', 'integer', Rule::exists('colors', 'id')],
            'variants.*.sku' => ['nullable', 'string', 'max:40', 'distinct:ignore_case'],
            'variants.*.barcode' => ['nullable', 'string', 'max:60', 'distinct'],
            'variants.*.sale_price' => ['required', 'numeric', 'min:0.01', 'max:9999999'],
            'variants.*.is_active' => ['boolean'],
        ];
    }

    /**
     * Reglas entre variantes: ninguna talla + color repetida, y códigos que no use otra variante (ni una eliminada).
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $seen = [];
                foreach ($this->input('variants') as $index => $row) {
                    $key = ProductVariant::optionKey($row['size_id'] ?? null, $row['color_id'] ?? null);
                    if (isset($seen[$key])) {
                        $validator->errors()->add("variants.{$index}.size_id", 'Esta talla y color ya está en la lista.');
                    }
                    $seen[$key] = true;

                    foreach (['sku' => 'SKU', 'barcode' => 'código de barras'] as $column => $label) {
                        if (filled($row[$column] ?? null) && $this->codeIsTaken($column, $row[$column], $row, $key)) {
                            $validator->errors()->add("variants.{$index}.{$column}", "Otro producto ya usa ese {$label}.");
                        }
                    }
                }
            },
        ];
    }

    /**
     * ¿Otra variante usa ese código? No cuenta la misma fila, ni la variante eliminada de este producto con la misma
     * talla y color: esa se recupera al guardar (ver ProductService).
     *
     * @param  array<string, mixed>  $row
     */
    private function codeIsTaken(string $column, string $code, array $row, string $optionKey): bool
    {
        $productId = $this->route('product')?->id;

        return ProductVariant::withTrashed()
            ->where($column, $code)
            ->when($row['id'] ?? null, fn ($query, $id) => $query->whereKeyNot($id))
            ->get()
            ->reject(fn (ProductVariant $variant) => $variant->trashed()
                && $variant->product_id === $productId
                && ProductVariant::optionKey($variant->size_id, $variant->color_id) === $optionKey)
            ->isNotEmpty();
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'name' => 'nombre',
            'type' => 'tipo',
            'category_id' => 'categoría',
            'brand_id' => 'marca',
            'sport' => 'deporte',
            'team' => 'equipo',
            'gender' => 'género',
            'description' => 'descripción',
            'min_stock' => 'stock mínimo',
            'image' => 'foto',
            'variants' => 'variantes',
            'variants.*.size_id' => 'talla',
            'variants.*.color_id' => 'color',
            'variants.*.sku' => 'SKU',
            'variants.*.barcode' => 'código de barras',
            'variants.*.sale_price' => 'precio',
        ];
    }
}
