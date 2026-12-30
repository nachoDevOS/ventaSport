<?php

/*
| CONFIGURACIÓN DE LA TIENDA
| Valores del negocio que se pueden cambiar sin tocar código.
*/

return [

    // Moneda que se muestra en pantallas y tickets
    'currency' => 'Bs',

    // Formas de pago del punto de venta. El pago mixto es una venta con las dos.
    // "efectivo" es la única que se cuenta al cerrar la caja y la única que da cambio.
    'payment_methods' => [
        'efectivo' => 'Efectivo',
        'qr' => 'QR',
    ],

    // Si la diferencia del cierre de caja (faltante o sobrante) supera este monto,
    // el cierre queda "pendiente de revisión" hasta que alguien con caja.aprobar lo apruebe.
    'cash_difference_limit' => 10,

    // ¿El cajero ve cuánto efectivo DEBERÍA haber en su caja? true = sí.
    // false = cierre ciego: cuenta y escribe el monto sin saber cuánto debería dar.
    'show_expected_cash' => true,

    // Descuento general máximo de una venta (% del subtotal), para quien tiene el permiso ventas.descontar.
    'discount_limit' => 20,

];
