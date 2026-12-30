<?php

namespace Database\Factories;

use App\Models\Color;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ProductVariant>
 */
class ProductVariantFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'product_id' => Product::factory(),
            'size_id' => Size::factory(),
            'color_id' => Color::factory(),
            'sku' => fake()->unique()->numerify('SKU-######'),
            'barcode' => fake()->unique()->ean13(),
            'sale_price' => 100,
            'is_active' => true,
        ];
    }

    /** Sin talla ni color: la única variante de un accesorio. */
    public function plain(): static
    {
        return $this->state(fn (array $attributes) => ['size_id' => null, 'color_id' => null]);
    }
}
