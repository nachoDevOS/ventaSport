<?php

namespace Tests\Feature\Store;

use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashSession;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\User;
use App\Services\CashService;
use App\Services\InventoryService;
use Illuminate\Testing\TestResponse;

/**
 * Atajos para armar escenarios de la tienda en las pruebas.
 */
trait StoreHelpers
{
    protected function userWithRole(string $role, ?Branch $branch = null): User
    {
        return User::factory()->withRole($role)->create(['branch_id' => $branch?->id]);
    }

    /** Variante lista para vender, con stock si se indica sucursal (entra al kardex como ajuste). */
    protected function variant(float $price = 100, ?Branch $branch = null, int $stock = 0, float $cost = 60, array $attributes = []): ProductVariant
    {
        $variant = ProductVariant::factory()->create(['sale_price' => $price] + $attributes);
        if ($branch && $stock > 0) {
            $this->addStock($variant, $branch, $stock, $cost);
        }

        return $variant;
    }

    protected function addStock(ProductVariant $variant, Branch $branch, int $quantity, float $cost = 60): void
    {
        app(InventoryService::class)->increase($variant, $branch->id, $quantity, 'ajuste_entrada', $cost, null, 'Prueba');
    }

    protected function stockOf(ProductVariant $variant, Branch $branch): int
    {
        return app(InventoryService::class)->stock($variant->id, $branch->id);
    }

    /** Abre un turno en una caja nueva de la sucursal, con un monto general. */
    protected function openCash(User $user, Branch $branch, float $amount = 100): CashSession
    {
        return app(CashService::class)->open(CashRegister::factory()->create(['branch_id' => $branch->id]), $user, $amount);
    }

    /**
     * Cobra como lo hace el punto de venta.
     *
     * @param  array<int, int>  $quantities  [id de variante => cantidad]
     * @param  array<string, float>  $payments  ['efectivo' => 50, 'qr' => 30]
     */
    protected function sell(User $cashier, array $quantities, array $payments, array $extra = []): TestResponse
    {
        return $this->actingAs($cashier)->post('/admin/sales', [
            'items' => collect($quantities)->map(fn (int $quantity, int $id) => ['product_variant_id' => $id, 'quantity' => $quantity])->values()->all(),
            'payments' => collect($payments)->map(fn (float $amount, string $method) => ['method' => $method, 'amount' => $amount])->values()->all(),
        ] + $extra);
    }

    /** Datos del formulario de producto. */
    protected function productData(array $variants, array $attributes = []): array
    {
        return $attributes + [
            'name' => 'Camiseta titular', 'type' => 'uniforme', 'gender' => 'unisex', 'min_stock' => 3, 'is_active' => true, 'variants' => $variants,
        ];
    }

    protected function productWithVariants(int $count): Product
    {
        $product = Product::factory()->create();
        ProductVariant::factory($count)->create(['product_id' => $product->id]);

        return $product;
    }
}
