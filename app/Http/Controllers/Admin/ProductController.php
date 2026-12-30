<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\DeleteRequest;
use App\Http\Requests\Admin\ProductRequest;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Color;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use App\Services\ProductService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * CATÁLOGO DE PRODUCTOS (uniformes y accesorios) con sus variantes de talla y color.
 * Permisos: productos.ver · productos.crear · productos.editar · productos.eliminar
 */
class ProductController extends Controller
{
    public function __construct(private ProductService $products) {}

    /** GET /admin/products — lista con buscador y filtros. El stock es la suma de las sucursales permitidas. */
    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'type', 'category', 'brand', 'status', 'per_page']);
        $allowed = $request->user()->allowedBranchIds();

        $products = Product::search($filters['search'] ?? null)
            ->with([
                'category:id,name', 'brand:id,name', 'variants.size:id,name,sort_order', 'variants.color:id,name,hex',
                'variants.stocks' => fn ($q) => $q->whereIn('branch_id', $allowed)->select('id', 'product_variant_id', 'branch_id', 'quantity'),
            ])
            ->when($filters['type'] ?? null, fn (Builder $q, $type) => $q->where('type', $type))
            ->when($filters['category'] ?? null, fn (Builder $q, $id) => $q->where('category_id', $id))
            ->when($filters['brand'] ?? null, fn (Builder $q, $id) => $q->where('brand_id', $id))
            ->when($filters['status'] ?? null, fn (Builder $q, $status) => $q->where('is_active', $status === 'active'))
            ->latest('id')
            ->paginate($this->perPage($request))
            ->withQueryString()
            ->through(fn (Product $product) => [
                ...$product->only('id', 'name', 'type', 'team', 'sport', 'image', 'image_thumb', 'min_stock', 'is_active'),
                'category' => $product->category?->name,
                'brand' => $product->brand?->name,
                'variants' => $this->variantRows($product),
            ]);

        return Inertia::render('admin/products/index', [
            'products' => $products,
            'filters' => $filters,
            'types' => Product::TYPES,
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'brands' => Brand::orderBy('name')->get(['id', 'name']),
            'stats' => [
                'total' => Product::count(),
                'uniforms' => Product::where('type', 'uniforme')->count(),
                'accessories' => Product::where('type', 'accesorio')->count(),
                'variants' => ProductVariant::count(),
            ],
        ]);
    }

    /** GET /admin/products/search?q=&branch= — productos con sus variantes para comprar o ajustar (JSON). */
    public function lookup(Request $request): JsonResponse
    {
        abort_unless($request->user()->canAny(['compras.crear', 'inventario.ajustar']), 403);
        $branchId = $request->integer('branch');
        abort_unless(in_array($branchId, $request->user()->allowedBranchIds()), 403);

        return response()->json($this->products->search((string) $request->query('q'), $branchId, withCost: true));
    }

    public function create(): Response
    {
        return Inertia::render('admin/products/form', ['product' => null, ...$this->options()]);
    }

    public function store(ProductRequest $request): RedirectResponse
    {
        $product = $this->products->save(null, $this->attributes($request), $request->validated('variants'));

        return to_route('admin.products.show', $product)->with('success', "Producto {$product->name} creado.");
    }

    /** GET /admin/products/{product} — ficha: variantes, stock por sucursal y precios. */
    public function show(Request $request, Product $product): Response
    {
        $allowed = $request->user()->allowedBranchIds();
        $product->load([
            'category:id,name', 'brand:id,name', 'registeredBy:id,name', 'variants.size:id,name,sort_order', 'variants.color:id,name,hex',
            'variants.stocks' => fn ($q) => $q->whereIn('branch_id', $allowed)->select('id', 'product_variant_id', 'branch_id', 'quantity'),
        ]);

        return Inertia::render('admin/products/show', [
            'product' => [
                ...$product->only('id', 'name', 'type', 'team', 'sport', 'description', 'image', 'min_stock', 'is_active', 'created_at'),
                'type_label' => Product::TYPES[$product->type] ?? $product->type,
                'gender' => Product::GENDERS[$product->gender] ?? null,
                'category' => $product->category?->name,
                'brand' => $product->brand?->name,
                'registered_by' => $product->registeredBy?->name,
                'variants' => $this->variantRows($product),
            ],
            'branches' => Branch::whereIn('id', $allowed)->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function edit(Product $product): Response
    {
        $product->load('variants.size', 'variants.color', 'variants.stocks');

        return Inertia::render('admin/products/form', [
            'product' => [
                ...$product->only('id', 'name', 'type', 'category_id', 'brand_id', 'sport', 'team', 'gender', 'description', 'image', 'min_stock', 'is_active'),
                'variants' => $product->sortedVariants()->map(fn (ProductVariant $variant) => [
                    ...$variant->only('id', 'size_id', 'color_id', 'sku', 'barcode', 'is_active'),
                    'sale_price' => (float) $variant->sale_price,
                    'stock' => (int) $variant->stocks->sum('quantity'),
                ]),
            ],
            ...$this->options(),
        ]);
    }

    public function update(ProductRequest $request, Product $product): RedirectResponse
    {
        $this->products->save($product, $this->attributes($request, $product), $request->validated('variants'));

        return to_route('admin.products.show', $product)->with('success', "Producto {$product->name} actualizado.");
    }

    public function destroy(DeleteRequest $request, Product $product): RedirectResponse
    {
        $this->products->delete($product, $request->validated('reason'));

        return to_route('admin.products.index')->with('success', "Producto {$product->name} eliminado.");
    }

    /**
     * Datos del producto (sin las variantes), con la ruta de la foto.
     *
     * @return array<string, mixed>
     */
    private function attributes(ProductRequest $request, ?Product $product = null): array
    {
        return ['image' => $this->storeImage($request, 'image', 'products', $product?->image)]
            + collect($request->validated())->except(['image', 'remove_image', 'variants'])->all();
    }

    /**
     * Variantes con su stock total y por sucursal ("stocks": id de sucursal => cantidad).
     *
     * @return list<array<string, mixed>>
     */
    private function variantRows(Product $product): array
    {
        return $product->sortedVariants()->map(fn (ProductVariant $variant) => [
            ...$variant->only('id', 'sku', 'barcode', 'is_active'),
            'size' => $variant->size?->name,
            'color' => $variant->color?->name,
            'hex' => $variant->color?->hex,
            'price' => (float) $variant->sale_price,
            'stock' => (int) $variant->stocks->sum('quantity'),
            'stocks' => (object) $variant->stocks->pluck('quantity', 'branch_id')->all(),
        ])->all();
    }

    /** @return array<string, mixed> */
    private function options(): array
    {
        return [
            'types' => Product::TYPES,
            'genders' => Product::GENDERS,
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'brands' => Brand::orderBy('name')->get(['id', 'name']),
            'sizes' => Size::orderBy('sort_order')->orderBy('name')->get(['id', 'name']),
            'colors' => Color::orderBy('name')->get(['id', 'name', 'hex']),
            // Sugerencias de lo ya escrito, para no terminar con "Futbol", "fútbol" y "FUTBOL"
            'sports' => Product::whereNotNull('sport')->distinct()->orderBy('sport')->pluck('sport'),
            'teams' => Product::whereNotNull('team')->distinct()->orderBy('team')->pluck('team'),
        ];
    }
}
