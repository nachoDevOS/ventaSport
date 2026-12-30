<?php

namespace Tests\Feature\Store;

use App\Models\Branch;
use App\Models\Sale;
use App\Services\SaleService;
use Database\Seeders\StoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * REPORTES, DASHBOARD y acceso por rol a las pantallas de la tienda.
 */
class ReportsAndDashboardTest extends TestCase
{
    use RefreshDatabase, StoreHelpers;

    public function test_reports_add_completed_sales_and_split_the_discount_between_items()
    {
        $branch = Branch::factory()->create();
        $shirt = $this->variant(100, $branch, 10, 60);
        $ball = $this->variant(300, $branch, 10, 200);
        $manager = $this->userWithRole('Encargado', $branch);
        $this->openCash($manager, $branch);
        $this->sell($manager, [$shirt->id => 1, $ball->id => 1], ['efectivo' => 160, 'qr' => 200], ['discount' => 40, 'discount_reason' => 'Equipo'])->assertSessionHas('sale');
        $this->sell($manager, [$shirt->id => 1], ['qr' => 100]);
        app(SaleService::class)->cancel(Sale::latest('id')->first(), 'Prueba', $manager);

        $this->get('/admin/reports')->assertInertia(fn ($page) => $page->component('admin/reports/index', false)
            ->where('summary.sales_count', 1)->where('summary.revenue', 360)->where('summary.cost', 260)->where('summary.profit', 100)
            ->where('summary.discount', 40)->where('summary.cancelled', 1)
            // 300 menos sus 30 de descuento: el descuento se reparte según lo que vale cada producto
            ->where('topProducts.0.revenue', 270)->where('topProducts.0.profit', 70)->where('topProducts.1.revenue', 90)
            ->where('byMethod', fn ($rows) => collect($rows)->pluck('total', 'method')->all() == ['efectivo' => 160, 'qr' => 200])
            ->where('inventory.0.value', 9 * 60 + 9 * 200));

        $this->get('/admin/reports?from=2020-01-01&to=2020-01-31')->assertInertia(fn ($page) => $page->where('summary.sales_count', 0));
        $this->get('/admin/reports?branch='.Branch::factory()->create()->id)->assertForbidden();
    }

    public function test_the_dashboard_only_sends_what_each_role_may_see()
    {
        $branch = Branch::factory()->create();
        $shirt = $this->variant(100, $branch, 5, 60);
        $cashier = $this->userWithRole('Cajero', $branch);
        $this->openCash($cashier, $branch);
        $this->sell($cashier, [$shirt->id => 1], ['efectivo' => 100]);

        $this->actingAs($cashier)->get('/dashboard')->assertInertia(fn ($page) => $page
            ->where('sales', null)->where('inventory', null)->where('users', null)->where('mySales.total', 100));
        $this->actingAs($this->userWithRole('Encargado', $branch))->get('/dashboard')->assertInertia(fn ($page) => $page
            ->where('sales.summary.today', 100)->where('sales.summary.profit', 40)->where('users', null)->where('mySales', null)
            // Quedan 4 y el mínimo es 5
            ->where('inventory.lowStock.count', 1)->where('inventory.lowStock.items.0.stock', 4));
    }

    /**
     * @return array<string, array{string, list<string>, list<string>}>
     */
    public static function rolePages(): array
    {
        return [
            'cajero' => ['Cajero', ['products', 'sales', 'cash', 'cash/sessions'], ['inventory', 'purchases', 'reports', 'cash-registers', 'products/create', 'purchases/create']],
            'almacenero' => ['Almacenero', ['products', 'inventory', 'purchases', 'purchases/create'], ['pos', 'sales', 'cash', 'reports', 'products/create']],
            'operador' => ['Operador', [], ['pos', 'sales', 'cash', 'products', 'inventory', 'purchases', 'reports', 'branches']],
        ];
    }

    #[DataProvider('rolePages')]
    public function test_each_role_only_opens_its_screens(string $role, array $allowed, array $forbidden)
    {
        $this->actingAs($this->userWithRole($role, Branch::factory()->create()));

        foreach ($allowed as $page) {
            $this->get("/admin/{$page}")->assertOk();
        }
        foreach ($forbidden as $page) {
            $this->get("/admin/{$page}")->assertForbidden();
        }
    }

    public function test_the_demo_store_is_consistent_and_does_not_duplicate()
    {
        $this->seed(StoreSeeder::class);
        $sales = Sale::count();
        $this->seed(StoreSeeder::class);

        $this->assertGreaterThan(100, $sales);
        $this->assertSame($sales, Sale::count());
        // El stock de cada variante es exactamente la suma de su kardex
        $wrong = \DB::table('stocks')
            ->leftJoinSub(\DB::table('stock_movements')->selectRaw('product_variant_id, branch_id, SUM(quantity) as total')->groupBy('product_variant_id', 'branch_id'), 'k', fn ($join) => $join
                ->on('k.product_variant_id', '=', 'stocks.product_variant_id')->on('k.branch_id', '=', 'stocks.branch_id'))
            ->whereRaw('stocks.quantity <> COALESCE(k.total, 0)')->count();
        $this->assertSame(0, $wrong);

        $admin = $this->userWithRole('Administrador');
        foreach (['/dashboard', '/admin/reports', '/admin/sales', '/admin/products', '/admin/inventory', '/admin/purchases', '/admin/cash/sessions', '/admin/cash-registers', '/admin/cash-registers/1'] as $url) {
            $this->actingAs($admin)->get($url)->assertOk();
        }
    }
}
