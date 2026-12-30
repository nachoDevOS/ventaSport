<?php

namespace Tests\Feature\Store;

use App\Exceptions\BusinessException;
use App\Models\Branch;
use App\Models\CashSession;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Sale;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\CashService;
use App\Services\SaleService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * VENTAS: cobro en efectivo, QR y mixto, stock, descuentos y anulación.
 */
class SaleTest extends TestCase
{
    use RefreshDatabase, StoreHelpers;

    private Branch $branch;

    private User $cashier;

    private CashSession $session;

    protected function setUp(): void
    {
        parent::setUp();
        $this->branch = Branch::factory()->create();
        $this->cashier = $this->userWithRole('Cajero', $this->branch);
        $this->session = $this->openCash($this->cashier, $this->branch);
    }

    public function test_a_cash_sale_takes_the_stock_gives_change_and_keeps_only_the_total_in_the_register()
    {
        $shirt = $this->variant(120, $this->branch, 5, 70);

        $this->sell($this->cashier, [$shirt->id => 2], ['efectivo' => 300])
            ->assertRedirect(route('admin.pos'))
            ->assertSessionHas('sale', fn (array $sale) => $sale['number'] === 'V-000001' && (float) $sale['change'] === 60.0 && $sale['payment_labels'] === ['Efectivo']);

        $sale = Sale::firstOrFail();
        $this->assertEquals([240, 300, 60], [$sale->total, $sale->cash_received, $sale->change]);
        $this->assertSame(['efectivo' => '240.00'], $sale->payments()->pluck('amount', 'method')->all());
        $this->assertSame(3, $this->stockOf($shirt, $this->branch));
        $this->assertDatabaseHas('stock_movements', ['type' => 'venta', 'quantity' => -2, 'balance' => 3, 'reference_id' => $sale->id]);
        $this->assertSame($this->cashier->id, $sale->registerUser_id);
        // La venta recuerda el precio y el costo de ese momento
        $this->assertEquals([120, 70], [$sale->items->first()->unit_price, $sale->items->first()->unit_cost]);
    }

    public function test_a_mixed_sale_is_split_between_cash_and_qr()
    {
        $shirt = $this->variant(150, $this->branch, 5);

        $this->sell($this->cashier, [$shirt->id => 1], ['efectivo' => 100, 'qr' => 80])->assertSessionHasNoErrors();

        $sale = Sale::firstOrFail();
        // 80 por QR + 70 en efectivo: de los 100 que dio, 30 son cambio
        $this->assertEquals(['efectivo' => 70, 'qr' => 80], $sale->payments()->pluck('amount', 'method')->map(fn ($amount) => (float) $amount)->all());
        $this->assertEquals(30, $sale->change);
        $summary = app(CashService::class)->summary($this->session);
        $this->assertEquals([170, 80], [$summary['expected'], $summary['qr_balance']]);
    }

    /**
     * @return array<string, array{array<string, float>, string}>
     */
    public static function invalidPayments(): array
    {
        return [
            'efectivo insuficiente' => [['efectivo' => 99.99], 'El pago no alcanza'],
            'mixto insuficiente' => [['efectivo' => 40, 'qr' => 50], 'El pago no alcanza'],
            'QR mayor al total' => [['qr' => 101], 'El pago por QR no puede superar'],
        ];
    }

    #[DataProvider('invalidPayments')]
    public function test_payments_must_match_the_total(array $payments, string $message)
    {
        $shirt = $this->variant(100, $this->branch, 5);

        $this->sell($this->cashier, [$shirt->id => 1], $payments)
            ->assertSessionHas('error', fn (string $error) => str_contains($error, $message));

        $this->assertSame(0, Sale::count());
        $this->assertSame(5, $this->stockOf($shirt, $this->branch));
    }

    public function test_only_cash_and_qr_are_accepted_and_each_one_once()
    {
        $shirt = $this->variant(100, $this->branch, 5);

        $this->sell($this->cashier, [$shirt->id => 1], ['tarjeta' => 100])->assertSessionHasErrors('payments.0.method');
        $this->actingAs($this->cashier)->post('/admin/sales', [
            'items' => [['product_variant_id' => $shirt->id, 'quantity' => 1]],
            'payments' => [['method' => 'qr', 'amount' => 60], ['method' => 'qr', 'amount' => 60]],
        ])->assertSessionHasErrors('payments.0.method');
    }

    public function test_the_price_always_comes_from_the_catalog()
    {
        $shirt = $this->variant(100, $this->branch, 5);

        $this->actingAs($this->cashier)->post('/admin/sales', [
            'items' => [['product_variant_id' => $shirt->id, 'quantity' => 1, 'unit_price' => 1, 'price' => 1]],
            'payments' => [['method' => 'efectivo', 'amount' => 1]],
        ])->assertSessionHas('error');

        $this->assertSame(0, Sale::count());
    }

    public function test_if_one_item_has_no_stock_nothing_is_sold()
    {
        $shirt = $this->variant(100, $this->branch, 5);
        $ball = $this->variant(50, $this->branch, 1);

        $this->sell($this->cashier, [$shirt->id => 2, $ball->id => 2], ['efectivo' => 300])
            ->assertSessionHas('error', fn (string $error) => str_contains($error, 'Stock insuficiente') && str_contains($error, 'hay 1 y se piden 2'));

        $this->assertSame([5, 1], [$this->stockOf($shirt, $this->branch), $this->stockOf($ball, $this->branch)]);
        $this->assertSame(0, StockMovement::where('type', 'venta')->count());
    }

    public function test_the_same_variant_sent_twice_is_joined_so_it_cannot_oversell()
    {
        $shirt = $this->variant(100, $this->branch, 3);
        $rows = [['product_variant_id' => $shirt->id, 'quantity' => 2], ['product_variant_id' => $shirt->id, 'quantity' => 2]];

        $this->actingAs($this->cashier)->post('/admin/sales', ['items' => $rows, 'payments' => [['method' => 'qr', 'amount' => 400]]])->assertSessionHas('error');
        $this->addStock($shirt, $this->branch, 1);
        $this->post('/admin/sales', ['items' => $rows, 'payments' => [['method' => 'qr', 'amount' => 400]]])->assertSessionHas('sale');

        $this->assertSame([4], Sale::firstOrFail()->items()->pluck('quantity')->all());
    }

    public function test_the_stock_of_another_branch_cannot_be_sold()
    {
        $shirt = $this->variant(100, Branch::factory()->create(), 10);

        $this->sell($this->cashier, [$shirt->id => 1], ['efectivo' => 100])->assertSessionHas('error');
    }

    public function test_inactive_or_deleted_products_cannot_be_sold()
    {
        $inactiveVariant = $this->variant(100, $this->branch, 5, 60, ['is_active' => false]);
        $inactiveProduct = $this->variant(100, $this->branch, 5, 60, ['product_id' => Product::factory()->inactive()->create()->id]);
        $deleted = $this->variant(100, $this->branch, 5);
        $deleted->delete();

        $this->sell($this->cashier, [$inactiveVariant->id => 1], ['efectivo' => 100])->assertSessionHas('error');
        $this->sell($this->cashier, [$inactiveProduct->id => 1], ['efectivo' => 100])->assertSessionHas('error');
        $this->sell($this->cashier, [$deleted->id => 1], ['efectivo' => 100])->assertSessionHasErrors('items.0.product_variant_id');
        $this->assertSame(0, Sale::count());
    }

    public function test_a_registered_customer_is_found_by_code_and_copied_to_the_sale()
    {
        $shirt = $this->variant(100, $this->branch, 5);
        $customer = Customer::factory()->create()->fresh();

        $this->sell($this->cashier, [$shirt->id => 1], ['qr' => 100], ['customer_code' => $customer->code])->assertSessionHas('sale');
        $this->sell($this->cashier, [$shirt->id => 1], ['qr' => 100])->assertSessionHas('sale');

        [$registered, $anonymous] = Sale::orderBy('id')->get();
        $this->assertSame([$customer->id, $customer->full_name, $customer->document], [$registered->customer_id, $registered->customer_name, $registered->customer_document]);
        $this->assertSame([null, 'S/N'], [$anonymous->customer_id, $anonymous->customer_name]);
    }

    public function test_selling_needs_an_open_cash_register()
    {
        $shirt = $this->variant(100, $this->branch, 5);
        $other = $this->userWithRole('Cajero', $this->branch);

        $this->sell($other, [$shirt->id => 1], ['efectivo' => 100])->assertRedirect(route('admin.cash.index'))->assertSessionHas('info');
        $this->actingAs($other)->get('/admin/pos')->assertRedirect(route('admin.cash.index'));

        app(CashService::class)->close($this->session, 100);
        $this->expectException(BusinessException::class);
        app(SaleService::class)->create($this->session, $this->cashier, ['items' => [['product_variant_id' => $shirt->id, 'quantity' => 1]], 'payments' => [['method' => 'efectivo', 'amount' => 100]]]);
    }

    public function test_a_discount_needs_permission_reason_and_stays_within_the_limit()
    {
        $shirt = $this->variant(100, $this->branch, 10, 50);
        $discount = fn (float $amount, ?string $reason = 'Compra de equipo') => ['discount' => $amount, 'discount_reason' => $reason];

        $this->sell($this->cashier, [$shirt->id => 1], ['efectivo' => 100], $discount(10))
            ->assertSessionHas('error', 'No tienes permiso para dar descuentos.');

        $manager = $this->userWithRole('Encargado', $this->branch);
        $this->openCash($manager, $this->branch);
        $this->sell($manager, [$shirt->id => 1], ['efectivo' => 100], $discount(10, null))->assertSessionHasErrors('discount_reason');
        $this->sell($manager, [$shirt->id => 1], ['efectivo' => 100], $discount(20.01))->assertSessionHas('error', fn (string $error) => str_contains($error, '20%'));
        $this->sell($manager, [$shirt->id => 1], ['efectivo' => 80], $discount(20))->assertSessionHas('sale');

        $sale = Sale::sole();
        $this->assertEquals([100, 20, 80], [$sale->subtotal, $sale->discount, $sale->total]);
    }

    public function test_a_discount_below_cost_needs_approval()
    {
        $shirt = $this->variant(100, $this->branch, 10, 95);
        $manager = $this->userWithRole('Encargado', $this->branch);
        $this->openCash($manager, $this->branch);
        $extra = ['discount' => 10, 'discount_reason' => 'Liquidación'];

        $this->sell($manager, [$shirt->id => 1], ['efectivo' => 90], $extra)->assertSessionHas('error', fn (string $error) => str_contains($error, 'debajo del costo'));
        $this->assertSame(10, $this->stockOf($shirt, $this->branch));

        $manager->givePermissionTo('ventas.aprobar');
        $this->sell($manager->fresh(), [$shirt->id => 1], ['efectivo' => 90], $extra)->assertSessionHas('sale');
    }

    public function test_cancelling_returns_the_stock_and_the_money_and_only_works_once()
    {
        $shirt = $this->variant(100, $this->branch, 5);
        $this->sell($this->cashier, [$shirt->id => 2], ['efectivo' => 200]);
        $sale = Sale::firstOrFail();
        $manager = $this->userWithRole('Encargado', $this->branch);

        $this->actingAs($this->cashier)->post("/admin/sales/{$sale->id}/cancel", ['reason' => 'X'])->assertForbidden();
        $this->actingAs($manager)->post("/admin/sales/{$sale->id}/cancel")->assertSessionHasErrors('reason');
        $this->post("/admin/sales/{$sale->id}/cancel", ['reason' => 'Talla equivocada'])->assertSessionHas('success');
        $this->post("/admin/sales/{$sale->id}/cancel", ['reason' => 'Otra vez'])->assertSessionHas('error');

        $sale->refresh();
        $this->assertSame(['anulada', 'Talla equivocada', $manager->id], [$sale->status, $sale->cancel_reason, $sale->cancelUser_id]);
        $this->assertSame(5, $this->stockOf($shirt, $this->branch));
        $this->assertEquals(100, app(CashService::class)->expectedCash($this->session));

        // Sale de la lista normal; se ve con su filtro
        $this->get('/admin/sales')->assertInertia(fn ($page) => $page->component('admin/sales/index', false)->has('sales.data', 0));
        $this->get('/admin/sales?status=anulada')->assertInertia(fn ($page) => $page->has('sales.data', 1));
    }

    public function test_a_sale_cannot_be_cancelled_after_closing_the_register_or_if_its_cash_was_spent()
    {
        $shirt = $this->variant(100, $this->branch, 5);
        $manager = $this->userWithRole('Encargado', $this->branch);
        $this->sell($this->cashier, [$shirt->id => 1], ['efectivo' => 100]);
        $sale = Sale::firstOrFail();

        // Había 100 + 100: se gastan 150, quedan 50 y no alcanza para devolver 100
        app(CashService::class)->addMovement($this->session, 'egreso', 150, 'Pago de flete');
        $this->actingAs($manager)->post("/admin/sales/{$sale->id}/cancel", ['reason' => 'X'])->assertSessionHas('error', fn (string $error) => str_contains($error, 'no hay suficiente efectivo'));
        $this->assertSame([Sale::COMPLETED, 4], [$sale->fresh()->status, $this->stockOf($shirt, $this->branch)]);

        app(CashService::class)->close($this->session, 50);
        $this->post("/admin/sales/{$sale->id}/cancel", ['reason' => 'X'])->assertSessionHas('error', fn (string $error) => str_contains($error, 'ya se cerró'));
    }

    public function test_users_of_a_branch_do_not_see_sales_of_another()
    {
        $shirt = $this->variant(100, $this->branch, 5);
        $this->sell($this->cashier, [$shirt->id => 1], ['qr' => 100]);
        $sale = Sale::firstOrFail();
        $stranger = $this->userWithRole('Encargado', Branch::factory()->create());

        $this->actingAs($stranger)->get("/admin/sales/{$sale->id}")->assertForbidden();
        $this->post("/admin/sales/{$sale->id}/cancel", ['reason' => 'X'])->assertForbidden();
        $this->get('/admin/sales')->assertInertia(fn ($page) => $page->has('sales.data', 0));
        $this->actingAs($this->cashier)->get("/admin/sales/{$sale->id}")
            ->assertInertia(fn ($page) => $page->component('admin/sales/show', false)->where('sale.number', 'V-000001')->has('sale.items.0.variant.product')->has('sale.payments', 1));
    }

    public function test_the_list_filters_by_payment_type()
    {
        $shirt = $this->variant(100, $this->branch, 9);
        $this->sell($this->cashier, [$shirt->id => 1], ['efectivo' => 100]);
        $this->sell($this->cashier, [$shirt->id => 1], ['qr' => 100]);
        $this->sell($this->cashier, [$shirt->id => 1], ['efectivo' => 50, 'qr' => 50]);

        foreach (['efectivo' => 'V-000001', 'qr' => 'V-000002', 'mixto' => 'V-000003'] as $method => $number) {
            $this->actingAs($this->cashier)->get("/admin/sales?method={$method}")
                ->assertInertia(fn ($page) => $page->has('sales.data', 1)->where('sales.data.0.number', $number));
        }
    }
}
