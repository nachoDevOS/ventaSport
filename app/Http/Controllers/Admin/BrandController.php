<?php

namespace App\Http\Controllers\Admin;

use App\Models\Brand;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\Rule;

/** Marcas de los productos, incluida la marca propia. */
class BrandController extends ResourceController
{
    protected function model(): string
    {
        return Brand::class;
    }

    protected function meta(): array
    {
        return [
            'title' => 'Marcas',
            'singular' => 'Marca',
            'description' => 'Marcas de los productos, incluida la marca propia.',
            'route' => 'admin.brands',
            'permission' => 'productos',
        ];
    }

    protected function query(): Builder
    {
        return Brand::withCount('products');
    }

    protected function fields(): array
    {
        return [
            ['name' => 'name', 'label' => 'Nombre', 'type' => 'text', 'placeholder' => 'Adidas'],
        ];
    }

    protected function columns(): array
    {
        return [
            ['key' => 'name', 'label' => 'Nombre'],
            ['key' => 'products_count', 'label' => 'Productos'],
        ];
    }

    protected function rules(?Model $model): array
    {
        return [
            'name' => ['required', 'string', 'max:255', Rule::unique('brands')->ignore($model)],
        ];
    }

    protected function deleteBlocker(Model $model): ?string
    {
        return $model->products()->exists() ? "No se puede eliminar: hay productos con {$model->name}." : null;
    }
}
