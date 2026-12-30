<?php

namespace Tests\Unit;

use App\Models\Color;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Nombre y clave de una variante (talla + color). No usa la base de datos. */
class ProductVariantTest extends TestCase
{
    /** @return array<string, array{?string, ?string, string}> */
    public static function optionCombinations(): array
    {
        return [
            'size and color' => ['M', 'Rojo', 'Camiseta titular · M / Rojo'],
            'only size' => ['M', null, 'Camiseta titular · M'],
            'only color' => [null, 'Rojo', 'Camiseta titular · Rojo'],
            'without options' => [null, null, 'Camiseta titular'],
        ];
    }

    #[DataProvider('optionCombinations')]
    public function test_the_full_name_only_shows_the_options_the_variant_has(?string $size, ?string $color, string $expected): void
    {
        $variant = new ProductVariant;
        $variant->setRelation('product', new Product(['name' => 'Camiseta titular']));
        $variant->setRelation('size', $size ? new Size(['name' => $size]) : null);
        $variant->setRelation('color', $color ? new Color(['name' => $color]) : null);

        $this->assertSame($expected, $variant->fullName());
    }

    public function test_the_option_key_is_the_same_for_form_text_and_database_numbers(): void
    {
        $this->assertSame(ProductVariant::optionKey(3, 7), ProductVariant::optionKey('3', '7'));
        $this->assertSame(ProductVariant::optionKey(null, null), ProductVariant::optionKey('', ''));
        $this->assertNotSame(ProductVariant::optionKey(3, null), ProductVariant::optionKey(null, 3));
        $this->assertNotSame(ProductVariant::optionKey(1, 11), ProductVariant::optionKey(11, 1));
    }
}
