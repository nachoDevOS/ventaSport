<?php

namespace Tests\Feature\Store;

use App\Models\Branch;
use App\Models\Color;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * BUSCADORES del punto de venta: productos con sus tallas y colores, código de barras y clientes.
 */
class PosSearchTest extends TestCase
{
    use RefreshDatabase, StoreHelpers;

    private Branch $branch;

    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->branch = Branch::factory()->create();
        $this->cashier = $this->userWithRole('Cajero', $this->branch);
    }

    public function test_a_product_comes_with_its_sizes_and_colors_in_order_and_the_stock_of_my_branch()
    {
        $this->openCash($this->cashier, $this->branch);
        $product = Product::factory()->create(['name' => 'Camiseta Oriente']);
        $red = Color::factory()->create(['name' => 'Rojo', 'hex' => '#FF0000']);
        $large = $this->variant(80, $this->branch, 2, 50, ['product_id' => $product->id, 'color_id' => $red->id, 'size_id' => Size::factory()->create(['name' => 'L', 'sort_order' => 3])->id]);
        $small = $this->variant(75, null, 0, 0, ['product_id' => $product->id, 'color_id' => $red->id, 'size_id' => Size::factory()->create(['name' => 'S', 'sort_order' => 1])->id]);
        $this->addStock($small, Branch::factory()->create(), 9);

        $response = $this->actingAs($this->cashier)->getJson('/admin/pos/search?q=oriente')->assertOk()->assertJsonCount(1);

        $response->assertJsonPath('0.stock', 2)
            ->assertJsonPath('0.scanned_variant_id', null)
            ->assertJsonPath('0.variants.0.size', 'S')->assertJsonPath('0.variants.0.stock', 0)
            ->assertJsonPath('0.variants.1.id', $large->id)->assertJsonPath('0.variants.1.stock', 2)->assertJsonPath('0.variants.1.hex', '#FF0000');
        // El cajero no debe recibir el costo
        $this->assertArrayNotHasKey('cost', $response->json('0.variants.0'));
    }

    public function test_scanning_a_barcode_or_sku_points_to_the_exact_variant()
    {
        $this->openCash($this->cashier, $this->branch);
        $product = $this->productWithVariants(3);
        $variant = ProductVariant::where('product_id', $product->id)->skip(1)->first();

        $this->actingAs($this->cashier)->getJson("/admin/pos/search?q={$variant->barcode}")->assertJsonPath('0.scanned_variant_id', $variant->id);
        $this->getJson('/admin/pos/search?q='.strtolower($variant->sku))->assertJsonPath('0.scanned_variant_id', $variant->id);
    }

    public function test_words_can_be_in_the_product_the_team_or_the_color()
    {
        $this->openCash($this->cashier, $this->branch);
        $product = Product::factory()->create(['name' => 'Camiseta visitante', 'team' => 'Bolívar']);
        $this->variant(80, null, 0, 0, ['product_id' => $product->id, 'color_id' => Color::factory()->create(['name' => 'Celeste'])->id]);
        $this->variant();

        $this->actingAs($this->cashier)->getJson('/admin/pos/search?q=celeste+camiseta+bol')->assertJsonCount(1)->assertJsonPath('0.id', $product->id);
        $this->getJson('/admin/pos/search?q=camiseta+inexistente')->assertExactJson([]);
        $this->getJson('/admin/pos/search?q=')->assertExactJson([]);
        // Los comodines de SQL se buscan como texto
        $this->getJson('/admin/pos/search?q=%25')->assertExactJson([]);
    }

    public function test_inactive_products_and_variants_stay_out()
    {
        $this->openCash($this->cashier, $this->branch);
        $hidden = Product::factory()->inactive()->create(['name' => 'Oculto uno']);
        $this->variant(80, null, 0, 0, ['product_id' => $hidden->id]);
        $noVariants = Product::factory()->create(['name' => 'Oculto dos']);
        $this->variant(80, null, 0, 0, ['product_id' => $noVariants->id, 'is_active' => false]);

        $this->actingAs($this->cashier)->getJson('/admin/pos/search?q=oculto')->assertExactJson([]);
    }

    public function test_searching_needs_an_open_cash_register()
    {
        $this->actingAs($this->cashier)->getJson('/admin/pos/search?q=camiseta')->assertForbidden();
    }

    public function test_the_pos_only_offers_cash_and_qr()
    {
        $this->openCash($this->cashier, $this->branch);

        $this->actingAs($this->cashier)->get('/admin/pos')->assertInertia(fn ($page) => $page
            ->component('admin/sales/pos', false)
            ->where('paymentMethods', ['efectivo' => 'Efectivo', 'qr' => 'QR'])
            ->where('session.branch.id', $this->branch->id));
    }

    public function test_customers_are_searched_without_exposing_their_id()
    {
        $customer = Customer::factory()->create(['first_name' => 'Zulema', 'ci' => '7654321'])->fresh();
        Customer::factory()->inactive()->create(['first_name' => 'Zulema', 'ci' => '1111111']);

        $this->actingAs($this->cashier)->getJson('/admin/customers/search?q=zulema')
            ->assertExactJson([['code' => $customer->code, 'name' => $customer->full_name, 'document' => $customer->document]]);
        $this->actingAs($this->userWithRole('Almacenero'))->getJson('/admin/customers/search?q=zulema')->assertForbidden();
    }
}
