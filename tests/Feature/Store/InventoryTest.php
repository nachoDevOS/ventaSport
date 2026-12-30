<?php

namespace Tests\Feature\Store;

use App\Models\Branch;
use App\Models\Product;
use App\Models\Stock;
use App\Models\StockMovement;
use App\Services\InventoryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * INVENTARIO: ajustes, traspasos, costo promedio y kardex.
 */
class InventoryTest extends TestCase
{
    use RefreshDatabase, StoreHelpers;

    public function test_the_cost_is_the_weighted_average_of_what_came_in()
    {
        $branch = Branch::factory()->create();
        $variant = $this->variant(100, $branch, 10, 50);
        $this->addStock($variant, $branch, 30, 70);

        $this->assertEquals(65, Stock::sole()->unit_cost);

        // Vender no cambia el promedio; entrar sin costo tampoco
        $inventory = app(InventoryService::class);
        $inventory->decrease($variant, $branch->id, 15, 'baja');
        $inventory->increase($variant, $branch->id, 5, 'ajuste_entrada');
        $this->assertEquals([30, 65], [Stock::sole()->quantity, Stock::sole()->unit_cost]);
    }

    public function test_adjustments_change_the_stock_and_leave_who_and_why_in_the_kardex()
    {
        $branch = Branch::factory()->create();
        $variant = $this->variant();
        $keeper = $this->userWithRole('Almacenero', $branch);
        $data = ['product_variant_id' => $variant->id, 'branch_id' => $branch->id, 'note' => 'Conteo'];

        $this->actingAs($keeper)->post('/admin/inventory/adjust', $data + ['type' => 'ajuste_entrada', 'quantity' => 10, 'unit_cost' => 40])->assertSessionHas('success');
        $this->post('/admin/inventory/adjust', $data + ['type' => 'baja', 'quantity' => 3])->assertSessionHas('success');
        $this->post('/admin/inventory/adjust', $data + ['type' => 'ajuste_salida', 'quantity' => 8])->assertSessionHas('error');
        $this->post('/admin/inventory/adjust', $data + ['type' => 'venta', 'quantity' => 1])->assertSessionHasErrors('type');
        $this->post('/admin/inventory/adjust', ['note' => ''] + $data + ['type' => 'baja', 'quantity' => 1])->assertSessionHasErrors('note');

        $this->assertSame(7, $this->stockOf($variant, $branch));
        $this->assertSame([[10, 10], [-3, 7]], StockMovement::orderBy('id')->get()->map(fn (StockMovement $m) => [$m->quantity, $m->balance])->all());
        $this->assertSame($keeper->id, StockMovement::first()->registerUser_id);
    }

    public function test_a_transfer_moves_units_and_cost_between_branches()
    {
        [$from, $to] = Branch::factory(2)->create();
        $variant = $this->variant(100, $from, 10, 40);
        $this->addStock($variant, $to, 5, 70);
        $this->actingAs($this->userWithRole('Almacenero', $from));
        $data = ['product_variant_id' => $variant->id, 'branch_id' => $from->id, 'to_branch_id' => $to->id];

        $this->post('/admin/inventory/transfer', $data + ['quantity' => 11])->assertSessionHas('error');
        $this->assertSame([10, 5], [$this->stockOf($variant, $from), $this->stockOf($variant, $to)]);

        $this->post('/admin/inventory/transfer', $data + ['quantity' => 5])->assertSessionHas('success');
        $this->assertSame([5, 10], [$this->stockOf($variant, $from), $this->stockOf($variant, $to)]);
        // (5 × 70 + 5 × 40) / 10
        $this->assertEquals(55, Stock::where('branch_id', $to->id)->value('unit_cost'));

        // No puede sacar stock de una sucursal que no es la suya, ni enviarlo a la misma
        $this->post('/admin/inventory/transfer', ['branch_id' => $to->id, 'to_branch_id' => $from->id, 'quantity' => 1] + $data)->assertSessionHasErrors('branch_id');
        $this->post('/admin/inventory/transfer', ['to_branch_id' => $from->id, 'quantity' => 1] + $data)->assertSessionHasErrors('to_branch_id');
    }

    public function test_the_list_shows_the_stock_of_the_branch_and_filters_low_and_out_of_stock()
    {
        $branch = Branch::factory()->create();
        $product = Product::factory()->create(['min_stock' => 5]);
        $enough = $this->variant(100, $branch, 6, 60, ['product_id' => $product->id]);
        $low = $this->variant(100, $branch, 5, 60, ['product_id' => $product->id]);
        $out = $this->variant(100, $branch, 1, 60, ['product_id' => $product->id]);
        app(InventoryService::class)->decrease($out, $branch->id, 1, 'baja');
        $never = $this->variant(100, null, 0, 0, ['product_id' => $product->id]);
        $this->addStock($never, Branch::factory()->create(), 50);
        $this->actingAs($this->userWithRole('Almacenero', $branch));

        $this->get('/admin/inventory')->assertInertia(fn ($page) => $page->component('admin/inventory/index', false)
            ->has('variants.data', 4)
            ->where('totals.units', 11)->where('totals.value', 660)->where('totals.low', 1)->where('totals.out', 1));
        $this->get('/admin/inventory?level=low')->assertInertia(fn ($page) => $page->has('variants.data', 1)->where('variants.data.0.id', $low->id));
        $this->get('/admin/inventory?level=out')->assertInertia(fn ($page) => $page->has('variants.data', 1)->where('variants.data.0.id', $out->id));
        $this->get('/admin/inventory?search='.$enough->barcode)->assertInertia(fn ($page) => $page->has('variants.data', 1)->where('variants.data.0.stock', 6));
        $this->get('/admin/inventory?branch='.Branch::latest('id')->value('id'))->assertForbidden();
    }

    public function test_the_kardex_shows_the_document_of_each_movement()
    {
        $branch = Branch::factory()->create();
        $variant = $this->variant(100, $branch, 5);
        $cashier = $this->userWithRole('Cajero', $branch);
        $this->openCash($cashier, $branch);
        $this->sell($cashier, [$variant->id => 2], ['efectivo' => 200]);

        $this->actingAs($this->userWithRole('Almacenero', $branch))->get("/admin/inventory/{$variant->id}")
            ->assertInertia(fn ($page) => $page->component('admin/inventory/show', false)
                ->where('stock.quantity', 3)->has('movements.data', 2)
                ->where('movements.data.0.document', 'V-000001')->where('movements.data.0.balance', 3)->where('movements.data.0.user', $cashier->name));
    }
}
