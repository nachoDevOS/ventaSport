<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validación del cobro en el punto de venta (POST /admin/sales).
 * Stock, precios, topes y cambio los revisa App\Services\SaleService. El permiso lo revisa la ruta.
 */
class SaleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_variant_id' => ['required', 'integer', Rule::exists('product_variants', 'id')->whereNull('deleted_at')],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:99999'],
            // Efectivo, QR o los dos (mixto). Puede venir vacío si el total es 0
            'payments' => ['present', 'array', 'max:2'],
            'payments.*.method' => ['required', 'distinct', Rule::in(array_keys(config('tienda.payment_methods')))],
            'payments.*.amount' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'payments.*.reference' => ['nullable', 'string', 'max:60'],
            'customer_code' => ['nullable', 'string', Rule::exists('customers', 'code')->whereNull('deleted_at')],
            'customer_name' => ['nullable', 'string', 'max:255'],
            'customer_document' => ['nullable', 'string', 'max:30'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_reason' => ['nullable', 'string', 'max:100', Rule::requiredIf(fn () => (float) $this->input('discount') > 0)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'items' => 'productos',
            'items.*.product_variant_id' => 'producto',
            'items.*.quantity' => 'cantidad',
            'payments' => 'pagos',
            'payments.*.method' => 'forma de pago',
            'payments.*.amount' => 'monto',
            'customer_code' => 'cliente',
            'discount' => 'descuento',
            'discount_reason' => 'motivo del descuento',
        ];
    }
}
