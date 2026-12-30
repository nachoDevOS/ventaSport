<?php

namespace App\Http\Controllers\Admin;

use App\Models\Size;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\Rule;

/** Tallas de los uniformes (S, M, L, 38…). El orden dice cómo se listan. */
class SizeController extends ResourceController
{
    protected function model(): string
    {
        return Size::class;
    }

    protected function meta(): array
    {
        return [
            'title' => 'Tallas',
            'singular' => 'Talla',
            'description' => 'Tallas de los uniformes (S, M, L, 38…). El orden dice cómo se listan.',
            'route' => 'admin.sizes',
            'permission' => 'productos',
        ];
    }

    protected function query(): Builder
    {
        return Size::withCount('variants');
    }

    protected function applyOrder(Builder $query): Builder
    {
        return $query->orderBy('sort_order')->orderBy('name');
    }

    protected function fields(): array
    {
        return [
            ['name' => 'name', 'label' => 'Nombre', 'type' => 'text', 'placeholder' => 'M'],
            ['name' => 'sort_order', 'label' => 'Orden', 'type' => 'number', 'default' => 0],
        ];
    }

    protected function columns(): array
    {
        return [
            ['key' => 'name', 'label' => 'Talla', 'type' => 'title'],
            ['key' => 'sort_order', 'label' => 'Orden'],
            ['key' => 'variants_count', 'label' => 'Variantes'],
        ];
    }

    protected function rules(?Model $model): array
    {
        return [
            'name' => ['required', 'string', 'max:20', Rule::unique('sizes')->ignore($model)],
            'sort_order' => ['required', 'integer', 'min:0', 'max:999'],
        ];
    }

    protected function deleteBlocker(Model $model): ?string
    {
        return $model->variants()->exists() ? "No se puede eliminar: hay productos en talla {$model->name}." : null;
    }
}
