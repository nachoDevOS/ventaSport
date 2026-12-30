<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Color de un producto. hex es su muestra (#RRGGBB).
 */
class Color extends Model
{
    use Auditable, HasFactory;

    protected $fillable = ['name', 'hex'];

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }
}
