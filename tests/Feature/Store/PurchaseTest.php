<?php

namespace Tests\Feature\Store;

use App\Models\Branch;
use App\Models\Purchase;
use App\Models\Stock;
use App\Models\Supplier;
use App\Services\InventoryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * COMPRAS: suben el stock, promedian el costo y se pueden anular mientras la mercadería siga ahí.
 */
class PurchaseTest extends TestCase
{
    use RefreshDatabase, StoreHelpers;

    private Branch $branch;

    protected function setUp(): void
    {
        parent::setUp();
        $this->branch = Branch::factory()->create();
    }

    private function purchaseData(array $items, array $extra = []): array
    {
        return $extra + ['branch_id' => $this->branch->id, 'supplier_id' => Supplier::factory()->create()->id, 'purchased_at' => today()->toDateString(), 'items' => $items];
    }

    public function test_a_purchase_adds_stock_and_averages_the_cost()
    {
        $medium = $this->variant(100, $this->branch, 10, 40);
        $large = $this->variant();

        $this->actingAs($this->userWithRole('Almacenero', $this->branch))->post('/admin/purchases', $this->purchaseData([
            ['product_variant_id' => $medium->id, 'quantity' => 10, 'unit_cost' => 60],
            ['product_variant_id' => $large->id, 'quantity' => 3, 'unit_cost' => 33.3333],
        ]))->assertSessionHas('success');

        $purchase = Purchase::sole();
        $this->assertSame('C-000001', $purchase->number);
        $this->assertEquals(700, $purchase->total);
        $this->assertSame([20, 3], [$this->stockOf($medium, $this->branch), $this->stockOf($large, $this->branch)]);
        $this->assertEquals(50, Stock::where('product_variant_id', $medium->id)->value('unit_cost'));
        $this->get("/admin/purchases/{$purchase->id}")->assertInertia(fn ($page) => $page->component('admin/purchases/show', false)->has('purchase.items', 2));
    }

    public function test_invalid_purchases_are_rejected()
    {
        $variant = $this->variant();
        $row = ['product_variant_id' => $variant->id, 'quantity' => 1, 'unit_cost' => 10];
        $this->actingAs($this->userWithRole('Almacenero', $this->branch));

        $this->post('/admin/purchases', $this->purchaseData([]))->assertSessionHasErrors('items');
        $this->post('/admin/purchases', $this->purchaseData([$row, $row]))->assertSessionHasErrors('items.0.product_variant_id');
        $this->post('/admin/purchases', $this->purchaseData([['quantity' => 0] + $row]))->assertSessionHasErrors('items.0.quantity');
        $this->post('/admin/purchases', $this->purchaseData([$row], ['purchased_at' => today()->addDay()->toDateString()]))->assertSessionHasErrors('purchased_at');
        $this->post('/admin/purchases', $this->purchaseData([$row], ['branch_id' => Branch::factory()->create()->id]))->assertSessionHasErrors('branch_id');
        $this->assertSame(0, Purchase::count());
    }

    public function test_cancelling_a_purchase_takes_its_units_and_its_cost_out()
    {
        $variant = $this->variant(100, $this->branch, 10, 40);
        $manager = $this->userWithRole('Encargado', $this->branch);
        $this->actingAs($manager)->post('/admin/purchases', $this->purchaseData([['product_variant_id' => $variant->id, 'quantity' => 10, 'unit_cost' => 60]]));
        $purchase = Purchase::sole();

        $this->post("/admin/purchases/{$purchase->id}/cancel", ['reason' => 'Factura duplicada'])->assertSessionHas('success');
        $this->post("/admin/purchases/{$purchase->id}/cancel", ['reason' => 'Otra vez'])->assertSessionHas('error');

        $this->assertSame('anulada', $purchase->fresh()->status);
        $this->assertEquals([10, 40], [Stock::sole()->quantity, Stock::sole()->unit_cost]);
    }

    public function test_a_purchase_cannot_be_cancelled_if_units_already_left()
    {
        $variant = $this->variant();
        $this->actingAs($this->userWithRole('Encargado', $this->branch))->post('/admin/purchases', $this->purchaseData([['product_variant_id' => $variant->id, 'quantity' => 5, 'unit_cost' => 60]]));
        app(InventoryService::class)->decrease($variant, $this->branch->id, 1, 'baja');

        $this->post('/admin/purchases/'.Purchase::sole()->id.'/cancel', ['reason' => 'X'])->assertSessionHas('error');

        $this->assertSame(['registrada', 4], [Purchase::sole()->status, $this->stockOf($variant, $this->branch)]);
    }

    public function test_the_product_picker_brings_the_cost_only_to_who_buys()
    {
        $variant = $this->variant(100, $this->branch, 5, 42);
        $url = "/admin/products/search?branch={$this->branch->id}&q={$variant->sku}";

        $this->actingAs($this->userWithRole('Almacenero', $this->branch))->getJson($url)->assertJsonPath('0.variants.0.cost', 42);
        $this->actingAs($this->userWithRole('Cajero', $this->branch))->getJson($url)->assertForbidden();
    }
}
