<?php

namespace App\Http\Controllers\Admin;

use App\Models\Color;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\Rule;

/** Colores de los productos, con su muestra. */
class ColorController extends ResourceController
{
    protected function model(): string
    {
        return Color::class;
    }

    protected function meta(): array
    {
        return [
            'title' => 'Colores',
            'singular' => 'Color',
            'description' => 'Colores de los productos, con su muestra.',
            'route' => 'admin.colors',
            'permission' => 'productos',
        ];
    }

    protected function query(): Builder
    {
        return Color::withCount('variants');
    }

    protected function fields(): array
    {
        return [
            ['name' => 'name', 'label' => 'Nombre', 'type' => 'text', 'placeholder' => 'Rojo'],
            ['name' => 'hex', 'label' => 'Muestra', 'type' => 'color', 'default' => '#2563EB'],
        ];
    }

    protected function columns(): array
    {
        return [
            ['key' => 'hex', 'label' => 'Muestra', 'type' => 'color'],
            ['key' => 'name', 'label' => 'Color', 'type' => 'title'],
            ['key' => 'variants_count', 'label' => 'Variantes'],
        ];
    }

    protected function rules(?Model $model): array
    {
        return [
            'name' => ['required', 'string', 'max:60', Rule::unique('colors')->ignore($model)],
            'hex' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ];
    }

    protected function deleteBlocker(Model $model): ?string
    {
        return $model->variants()->exists() ? "No se puede eliminar: hay productos en color {$model->name}." : null;
    }
}
