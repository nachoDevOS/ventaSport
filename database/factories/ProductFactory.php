<?php

namespace Database\Factories;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Camiseta '.fake()->unique()->numerify('modelo ####'),
            'type' => 'uniforme',
            'category_id' => Category::factory(),
            'brand_id' => Brand::factory(),
            'sport' => fake()->randomElement(['Fútbol', 'Básquet', 'Vóley']),
            'gender' => 'unisex',
            'min_stock' => 5,
            'is_active' => true,
        ];
    }

    /** Accesorio: normalmente con una sola variante, sin talla ni color. */
    public function accessory(): static
    {
        return $this->state(fn (array $attributes) => ['type' => 'accesorio', 'name' => 'Balón '.fake()->unique()->numerify('####')]);
    }

    /** Producto desactivado: no se puede vender. */
    public function inactive(): static
    {
        return $this->state(fn (array $attributes) => ['is_active' => false]);
    }
}
