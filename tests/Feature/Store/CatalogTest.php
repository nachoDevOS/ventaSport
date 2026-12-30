<?php

namespace Tests\Feature\Store;

use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Color;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use App\Services\InventoryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * CATÁLOGO: productos con tallas y colores, y catálogos simples.
 */
class CatalogTest extends TestCase
{
    use RefreshDatabase, StoreHelpers;

    public function test_a_uniform_is_saved_with_its_sizes_and_colors_and_gets_readable_skus()
    {
        $size = Size::factory()->create(['name' => 'M']);
        $color = Color::factory()->create(['name' => 'Rojo']);
        $this->actingAs($this->userWithRole('Encargado'));

        $this->post('/admin/products', $this->productData([
            ['size_id' => $size->id, 'color_id' => $color->id, 'sale_price' => 120, 'barcode' => '7770001'],
            ['size_id' => $size->id, 'color_id' => null, 'sale_price' => 110, 'sku' => 'propio-1'],
        ]))->assertSessionHasNoErrors()->assertRedirect(route('admin.products.show', Product::sole()));

        $id = str_pad((string) Product::sole()->id, 4, '0', STR_PAD_LEFT);
        $this->assertSame(["P{$id}-M-ROJ", 'PROPIO-1'], ProductVariant::orderBy('id')->pluck('sku')->all());
    }

    public function test_an_accessory_has_a_single_variant_without_size_or_color()
    {
        $this->actingAs($this->userWithRole('Encargado'))
            ->post('/admin/products', $this->productData([['sale_price' => 170]], ['name' => 'Balón', 'type' => 'accesorio']))->assertSessionHasNoErrors();

        $variant = ProductVariant::sole();
        $this->assertSame([null, null, 'Balón'], [$variant->size_id, $variant->color_id, $variant->fullName()]);
    }

    public function test_repeated_options_and_codes_in_use_are_rejected()
    {
        $size = Size::factory()->create();
        $used = $this->variant();
        $this->actingAs($this->userWithRole('Encargado'));

        $this->post('/admin/products', $this->productData([]))->assertSessionHasErrors('variants');
        $this->post('/admin/products', $this->productData([['size_id' => $size->id, 'sale_price' => 0]]))->assertSessionHasErrors('variants.0.sale_price');
        $this->post('/admin/products', $this->productData([['size_id' => $size->id, 'sale_price' => 1], ['size_id' => $size->id, 'sale_price' => 2]]))->assertSessionHasErrors('variants.1.size_id');
        $this->post('/admin/products', $this->productData([['sale_price' => 1, 'barcode' => $used->barcode]]))->assertSessionHasErrors('variants.0.barcode');
        // Un código de una variante eliminada sigue ocupado
        $used->delete();
        $this->post('/admin/products', $this->productData([['sale_price' => 1, 'sku' => $used->sku]]))->assertSessionHasErrors('variants.0.sku');
        $this->assertSame(1, Product::count());
    }

    public function test_editing_updates_adds_and_removes_variants_without_losing_history()
    {
        $product = $this->productWithVariants(2);
        [$kept, $removed] = $product->variants()->orderBy('id')->get();
        $this->actingAs($this->userWithRole('Encargado'));
        $row = fn (ProductVariant $variant, array $changes = []) => $changes + $variant->only('id', 'size_id', 'color_id', 'sku', 'barcode', 'sale_price');

        $this->put("/admin/products/{$product->id}", $this->productData([$row($kept, ['sale_price' => 199])]))->assertSessionHasNoErrors();
        $this->assertEquals(199, $kept->fresh()->sale_price);
        $this->assertSoftDeleted($removed);

        // Volver a agregar la misma talla y color recupera la variante, con su mismo SKU
        $this->put("/admin/products/{$product->id}", $this->productData([$row($kept), $row($removed, ['id' => null])]))->assertSessionHasNoErrors();
        $this->assertNotSoftDeleted($removed);
        $this->assertSame(2, ProductVariant::withTrashed()->count());
    }

    public function test_a_variant_of_another_product_cannot_be_edited_through_this_one()
    {
        $foreign = $this->variant(100);
        $product = $this->productWithVariants(1);

        $this->actingAs($this->userWithRole('Encargado'))
            ->put("/admin/products/{$product->id}", $this->productData([['id' => $foreign->id, 'sale_price' => 1]]))->assertNotFound();
        $this->assertEquals(100, $foreign->fresh()->sale_price);
    }

    public function test_products_and_variants_with_stock_cannot_be_deleted()
    {
        $branch = Branch::factory()->create();
        $variant = $this->variant(100, $branch, 1);
        $admin = $this->userWithRole('Administrador');
        $url = "/admin/products/{$variant->product_id}";

        $this->actingAs($admin)->delete($url, ['reason' => 'X'])->assertSessionHas('error');
        $this->put($url, $this->productData([['sale_price' => 50]]))->assertSessionHas('error');
        $this->assertSame([1, 1], [Product::count(), ProductVariant::count()]);

        app(InventoryService::class)->decrease($variant, $branch->id, 1, 'baja');
        $this->delete($url)->assertSessionHasErrors('reason');
        $this->delete($url, ['reason' => 'Fuera de temporada'])->assertSessionHas('success');
        $this->assertSoftDeleted('products', ['id' => $variant->product_id, 'deleteReason' => 'Fuera de temporada', 'deleteUser_id' => $admin->id]);
        $this->assertSoftDeleted($variant);
    }

    /**
     * @return array<string, array{string, array<string, mixed>}>
     */
    public static function catalogs(): array
    {
        return [
            'sucursales' => ['branches', ['code' => 'SUC-9', 'name' => 'Sur']],
            'proveedores' => ['suppliers', ['name' => 'Textil Sur']],
            'categorías' => ['categories', ['name' => 'Shorts']],
            'marcas' => ['brands', ['name' => 'Puma']],
            'tallas' => ['sizes', ['name' => 'XXL', 'sort_order' => 6]],
            'colores' => ['colors', ['name' => 'Lila', 'hex' => '#AA00FF']],
        ];
    }

    #[DataProvider('catalogs')]
    public function test_simple_catalogs_can_be_listed_created_edited_and_deleted(string $uri, array $data)
    {
        $this->actingAs($this->userWithRole('Administrador'));

        $this->post("/admin/{$uri}", $data)->assertSessionHasNoErrors()->assertSessionHas('success');
        $this->get("/admin/{$uri}?search={$data['name']}")->assertInertia(fn ($page) => $page->component('admin/resources/index', false)->has('rows.data', 1));
        $this->put("/admin/{$uri}/1", ['name' => 'Otro'] + $data)->assertSessionHas('success');
        $this->assertDatabaseHas($uri, ['id' => 1, 'name' => 'Otro']);
        $this->delete("/admin/{$uri}/1", ['reason' => 'Prueba'])->assertSessionHas('success');
        $this->assertSoftDeleted($uri, ['id' => 1, 'deleteReason' => 'Prueba']);

        $this->actingAs($this->userWithRole('Operador'))->get("/admin/{$uri}")->assertForbidden();
    }

    public function test_catalogs_in_use_cannot_be_deleted()
    {
        $variant = $this->variant();
        $this->actingAs($this->userWithRole('Administrador'));

        foreach (['categories' => Category::class, 'brands' => Brand::class, 'sizes' => Size::class, 'colors' => Color::class] as $uri => $model) {
            $this->delete("/admin/{$uri}/{$model::sole()->id}", ['reason' => 'X'])->assertSessionHas('error');
            $this->assertSame(1, $model::count());
        }
        $this->assertModelExists($variant);
    }
}
