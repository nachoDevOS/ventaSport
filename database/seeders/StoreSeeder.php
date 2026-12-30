<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\Brand;
use App\Models\CashRegister;
use App\Models\Category;
use App\Models\Color;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use App\Models\Stock;
use App\Models\Supplier;
use App\Models\User;
use App\Services\CashService;
use App\Services\ProductService;
use App\Services\PurchaseService;
use App\Services\SaleService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * TIENDA DE EJEMPLO: sucursales, catálogo de uniformes y accesorios, compras, y 45 días de caja y ventas.
 * Todo pasa por los mismos servicios que usa el sistema, así el kardex, los costos y la caja cuadran.
 * Si ya hay productos no crea nada: se puede correr varias veces.
 */
class StoreSeeder extends Seeder
{
    private const DAYS = 45;

    private const SIZES = ['XS' => 10, 'S' => 20, 'M' => 30, 'L' => 40, 'XL' => 50, 'XXL' => 60, '38' => 138, '39' => 139, '40' => 140, '41' => 141, '42' => 142, '43' => 143];

    private const COLORS = [
        'Rojo' => '#DC2626', 'Azul' => '#2563EB', 'Celeste' => '#38BDF8', 'Blanco' => '#FFFFFF', 'Negro' => '#111827',
        'Verde' => '#16A34A', 'Amarillo' => '#FACC15', 'Naranja' => '#F97316', 'Guindo' => '#881337',
    ];

    /** nombre, tipo, categoría, marca, deporte, equipo, género, tallas, colores, costo, precio */
    private const PRODUCTS = [
        ['Camiseta titular 2026', 'uniforme', 'Camisetas', 'Marathon', 'Fútbol', 'Selección Boliviana', 'hombre', ['S', 'M', 'L', 'XL'], ['Verde', 'Blanco'], 165, 280],
        ['Camiseta dama 2026', 'uniforme', 'Camisetas', 'Marathon', 'Fútbol', 'Selección Boliviana', 'mujer', ['S', 'M', 'L'], ['Verde'], 160, 270],
        ['Conjunto fútbol Pro', 'uniforme', 'Conjuntos', 'VentaSport', 'Fútbol', null, 'unisex', ['S', 'M', 'L', 'XL'], ['Rojo', 'Azul', 'Negro'], 75, 130],
        ['Conjunto fútbol infantil', 'uniforme', 'Conjuntos', 'VentaSport', 'Fútbol', null, 'nino', ['XS', 'S', 'M'], ['Rojo', 'Celeste'], 55, 95],
        ['Uniforme básquet Slam', 'uniforme', 'Conjuntos', 'VentaSport', 'Básquet', null, 'unisex', ['M', 'L', 'XL', 'XXL'], ['Naranja', 'Negro'], 85, 150],
        ['Uniforme vóley Spike', 'uniforme', 'Conjuntos', 'VentaSport', 'Vóley', null, 'mujer', ['S', 'M', 'L'], ['Azul', 'Guindo'], 80, 140],
        ['Short deportivo Dry', 'uniforme', 'Shorts', 'Nike', 'Fútbol', null, 'hombre', ['S', 'M', 'L', 'XL'], ['Negro', 'Blanco'], 60, 110],
        ['Buzo de entrenamiento', 'uniforme', 'Buzos', 'Adidas', 'Entrenamiento', null, 'unisex', ['S', 'M', 'L', 'XL'], ['Negro', 'Azul'], 190, 320],
        ['Peto de entrenamiento', 'uniforme', 'Petos', 'VentaSport', 'Entrenamiento', null, 'unisex', ['M', 'L'], ['Amarillo', 'Naranja'], 14, 28],
        ['Chimpunes Predator', 'accesorio', 'Calzado', 'Adidas', 'Fútbol', null, 'hombre', ['38', '39', '40', '41', '42', '43'], ['Negro'], 330, 520],
        ['Medias deportivas largas', 'accesorio', 'Medias', 'VentaSport', 'Fútbol', null, 'unisex', ['S', 'M', 'L'], ['Blanco', 'Negro', 'Rojo'], 11, 25],
        ['Canilleras Lite', 'accesorio', 'Protección', 'Nike', 'Fútbol', null, 'unisex', ['S', 'M', 'L'], [], 38, 70],
        ['Balón fútbol N.º 5', 'accesorio', 'Balones', 'Adidas', 'Fútbol', null, 'unisex', [], [], 95, 170],
        ['Balón básquet N.º 7', 'accesorio', 'Balones', 'Spalding', 'Básquet', null, 'unisex', [], [], 110, 195],
        ['Balón vóley Soft', 'accesorio', 'Balones', 'Mikasa', 'Vóley', null, 'unisex', [], [], 120, 210],
        ['Guantes de arquero', 'accesorio', 'Protección', 'Adidas', 'Fútbol', null, 'unisex', ['S', 'M', 'L'], [], 85, 160],
        ['Rodilleras vóley', 'accesorio', 'Protección', 'Mikasa', 'Vóley', null, 'unisex', ['M', 'L'], ['Negro', 'Blanco'], 48, 90],
        ['Mochila deportiva', 'accesorio', 'Bolsos', 'Nike', null, null, 'unisex', [], ['Negro', 'Azul'], 130, 230],
        ['Botella térmica 750 ml', 'accesorio', 'Hidratación', 'VentaSport', null, null, 'unisex', [], ['Negro', 'Celeste', 'Rojo'], 28, 55],
        ['Silbato profesional', 'accesorio', 'Arbitraje', 'VentaSport', null, null, 'unisex', [], [], 9, 20],
    ];

    public function __construct(
        private ProductService $products,
        private PurchaseService $purchases,
        private CashService $cash,
        private SaleService $sales,
    ) {}

    public function run(): void
    {
        if (Product::withTrashed()->exists()) {
            return;
        }

        // Azar fijo: los datos de ejemplo salen siempre iguales
        mt_srand(2026);

        $central = Branch::create(['code' => 'SUC-01', 'name' => 'Tienda Central', 'address' => 'Av. Principal 123', 'phone' => '71234567']);
        $north = Branch::create(['code' => 'SUC-02', 'name' => 'Tienda Norte', 'address' => 'Calle Comercio 456', 'phone' => '72345678']);
        $registers = collect([$central, $north])->map(fn (Branch $branch) => CashRegister::create(['branch_id' => $branch->id, 'name' => 'Caja 1']));
        CashRegister::create(['branch_id' => $central->id, 'name' => 'Caja 2']);

        $manager = $this->user('Encargado Demo', 'encargado@admin.com', 'Encargado', null);
        $cashiers = collect([
            $this->user('Cajero Central', 'cajero@admin.com', 'Cajero', $central),
            $this->user('Cajero Norte', 'cajero.norte@admin.com', 'Cajero', $north),
        ]);
        $this->user('Almacenero Demo', 'almacen@admin.com', 'Almacenero', null);

        try {
            Carbon::setTestNow(today()->subDays(self::DAYS + 1)->setTime(9, 0));
            auth()->setUser($manager);
            $this->createCatalog();
            $this->purchase($central, 14, 30);
            $this->purchase($north, 8, 18);

            for ($ago = self::DAYS; $ago >= 1; $ago--) {
                foreach ($cashiers as $index => $cashier) {
                    // El norte no abre los domingos
                    if ($index === 1 && today()->subDays($ago)->isSunday()) {
                        continue;
                    }
                    $this->workday($registers[$index], $cashier, $ago);
                }
                Carbon::setTestNow();
            }
        } finally {
            Carbon::setTestNow();
            auth()->forgetGuards();
        }
    }

    private function user(string $name, string $email, string $role, ?Branch $branch): User
    {
        $user = User::firstOrCreate(['email' => $email], [
            'name' => $name, 'password' => 'password', 'email_verified_at' => now(), 'branch_id' => $branch?->id,
        ]);
        $user->syncRoles([$role]);

        return $user;
    }

    private function createCatalog(): void
    {
        $sizes = collect(self::SIZES)->map(fn (int $order, string|int $name) => Size::create(['name' => (string) $name, 'sort_order' => $order])->id);
        $colors = collect(self::COLORS)->map(fn (string $hex, string $name) => Color::create(['name' => $name, 'hex' => $hex])->id);

        foreach (['Textiles Andinos SRL', 'Importadora Deportiva Sur', 'Distribuidora Cancha'] as $name) {
            Supplier::create(['name' => $name, 'nit' => (string) mt_rand(100000000, 999999999), 'phone' => '7'.mt_rand(1000000, 9999999)]);
        }

        foreach (self::PRODUCTS as [$name, $type, $category, $brand, $sport, $team, $gender, $sizeNames, $colorNames, , $price]) {
            $variants = [];
            foreach ($sizeNames ?: [null] as $sizeName) {
                foreach ($colorNames ?: [null] as $colorName) {
                    $variants[] = [
                        'size_id' => $sizeName === null ? null : $sizes[$sizeName],
                        'color_id' => $colorName === null ? null : $colors[$colorName],
                        'barcode' => '777'.str_pad((string) mt_rand(1, 9999999999), 10, '0', STR_PAD_LEFT),
                        'sale_price' => $price,
                    ];
                }
            }

            $this->products->save(null, [
                'name' => $name, 'type' => $type, 'sport' => $sport, 'team' => $team, 'gender' => $gender, 'min_stock' => 4,
                'category_id' => Category::firstOrCreate(['name' => $category])->id,
                'brand_id' => Brand::firstOrCreate(['name' => $brand])->id,
            ], $variants);
        }
    }

    /** Una compra por proveedor que cubre todo el catálogo. */
    private function purchase(Branch $branch, int $min, int $max): void
    {
        $costs = collect(self::PRODUCTS)->mapWithKeys(fn (array $row) => [$row[0] => $row[9]]);
        $suppliers = Supplier::orderBy('id')->get();

        ProductVariant::with('product')->orderBy('id')->get()->split($suppliers->count())
            ->each(fn (Collection $variants, int $index) => $this->purchases->create([
                'branch_id' => $branch->id,
                'supplier_id' => $suppliers[$index]->id,
                'invoice_number' => (string) mt_rand(1000, 9999),
                'purchased_at' => today()->toDateString(),
                'items' => $variants->map(fn (ProductVariant $variant) => [
                    'product_variant_id' => $variant->id,
                    'quantity' => mt_rand($min, $max),
                    'unit_cost' => $costs[$variant->product->name],
                ])->values()->all(),
            ]));
    }

    /** Un día de trabajo: abre con un monto, vende, a veces gasta algo, y cierra. */
    private function workday(CashRegister $register, User $cashier, int $ago): void
    {
        $at = fn (int $hour): Carbon => today()->subDays($ago)->setTime($hour, mt_rand(0, 59), mt_rand(0, 59));
        Carbon::setTestNow();
        $opensAt = $at(8);
        $moments = collect(range(1, mt_rand(2, 6)))->map(fn () => $at(mt_rand(9, 19)))->sort()->values();
        $closesAt = today()->subDays($ago)->setTime(20, 15);

        auth()->setUser($cashier);
        Carbon::setTestNow($opensAt);
        $session = $this->cash->open($register, $cashier, 200);
        $stocks = Stock::where('branch_id', $register->branch_id)->where('quantity', '>', 2)->with('variant')->get();
        $customers = Customer::where('is_active', true)->pluck('code');

        foreach ($moments as $moment) {
            Carbon::setTestNow($moment);
            $picked = $stocks->filter(fn (Stock $stock) => $stock->quantity > 2)->values();
            if ($picked->isEmpty()) {
                break;
            }
            $items = collect(range(1, mt_rand(1, 3)))->map(fn () => $picked[mt_rand(0, $picked->count() - 1)])->unique('id')->values()
                ->map(function (Stock $stock): array {
                    $quantity = mt_rand(1, 2);
                    // Copia en memoria para no pedir más de lo que hay
                    $stock->quantity -= $quantity;

                    return ['product_variant_id' => $stock->product_variant_id, 'quantity' => $quantity, 'price' => (float) $stock->variant->sale_price];
                });
            $total = round($items->sum(fn (array $item) => $item['quantity'] * $item['price']), 2);

            $this->sales->create($session, $cashier, [
                'items' => $items->map(fn (array $item) => ['product_variant_id' => $item['product_variant_id'], 'quantity' => $item['quantity']])->all(),
                'payments' => $this->payments($total),
                'customer_code' => $customers->isNotEmpty() && mt_rand(1, 3) === 1 ? $customers[mt_rand(0, $customers->count() - 1)] : null,
            ]);
        }

        Carbon::setTestNow($closesAt);
        if (mt_rand(1, 3) === 1) {
            $this->cash->addMovement($session, 'egreso', mt_rand(2, 8) * 5, ['Pasajes', 'Material de limpieza', 'Refrigerio'][mt_rand(0, 2)]);
        }
        $this->cash->close($session, $this->cash->expectedCash($session) + (mt_rand(1, 6) === 1 ? -2 : 0));
        Carbon::setTestNow();
    }

    /**
     * Efectivo (redondeado a billetes), QR o mixto.
     *
     * @return list<array{method: string, amount: float}>
     */
    private function payments(float $total): array
    {
        return match (mt_rand(1, 5)) {
            1, 2 => [['method' => 'efectivo', 'amount' => ceil($total / 50) * 50]],
            3, 4 => [['method' => 'qr', 'amount' => $total]],
            default => [['method' => 'efectivo', 'amount' => floor($total / 2)], ['method' => 'qr', 'amount' => $total - floor($total / 2)]],
        };
    }
}
