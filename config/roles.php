<?php

/*
| CATÁLOGO DE ROLES Y PERMISOS
|
| Aquí se declaran los MÓDULOS del sistema y qué ACCIONES tiene cada uno.
| Cada combinación es un permiso: "usuarios.ver", "usuarios.crear", "roles.ver"...
|
| Al agregar un módulo nuevo (ej: ventas):
|   1. Súmalo en 'modules' con sus acciones.
|   2. Corre:  php artisan permissions:sync
|   3. En Administración → Roles marca qué roles lo pueden usar.
|   4. Protege sus rutas con ->middleware('can:ventas.ver') (ver routes/admin.php).
*/

return [

    // Rol con TODOS los permisos siempre (no se puede editar ni eliminar). Ver AppServiceProvider (Gate::before).
    'super_admin' => 'Super Admin',

    // Rol que recibe quien se registra solo desde /register
    'default_role' => 'Operador',

    // Nombre en pantalla de cada acción (columnas de la tabla de permisos)
    'actions' => [
        'ver' => 'Ver',
        'crear' => 'Crear',
        'editar' => 'Editar',
        'eliminar' => 'Eliminar',
        'anular' => 'Anular',
        'ajustar' => 'Ajustar',
        'operar' => 'Operar',
        'aprobar' => 'Aprobar',
        'descontar' => 'Descontar',
        // Si un módulo nuevo necesita otra acción (ej: 'exportar' => 'Exportar'), agrégala aquí
    ],

    // Módulos del sistema (filas de la tabla de permisos)
    'modules' => [
        'usuarios' => [
            'label' => 'Usuarios',
            'description' => 'Cuentas del sistema. Editar incluye activar y desactivar.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'roles' => [
            'label' => 'Roles y permisos',
            'description' => 'Qué puede hacer cada rol.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'clientes' => [
            'label' => 'Clientes',
            'description' => 'Registro de clientes con sus datos personales, CI y foto.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'sucursales' => [
            'label' => 'Sucursales',
            'description' => 'Tiendas y almacenes de la empresa.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'productos' => [
            'label' => 'Productos',
            'description' => 'Catálogo: uniformes y accesorios, tallas, colores, categorías y marcas.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'proveedores' => [
            'label' => 'Proveedores',
            'description' => 'Fábricas, talleres y distribuidoras a los que se compra.',
            'actions' => ['ver', 'crear', 'editar', 'eliminar'],
        ],
        'compras' => [
            'label' => 'Compras',
            'description' => 'Ingreso de mercadería por talla y color.',
            'actions' => ['ver', 'crear', 'anular'],
        ],
        'inventario' => [
            'label' => 'Inventario',
            'description' => 'Stock por sucursal y kardex. Ajustar = inventario inicial, correcciones y bajas.',
            'actions' => ['ver', 'ajustar'],
        ],
        'ventas' => [
            'label' => 'Ventas',
            'description' => 'Punto de venta. Crear necesita una caja abierta. Descontar = dar un descuento a la venta. Aprobar = vender por debajo del costo.',
            'actions' => ['ver', 'crear', 'anular', 'descontar', 'aprobar'],
        ],
        'caja' => [
            'label' => 'Caja',
            'description' => 'Operar = abrir, movimientos y cerrar. Aprobar = revisar diferencias. Editar = registrar cajas.',
            'actions' => ['ver', 'operar', 'aprobar', 'editar'],
        ],
        'reportes' => [
            'label' => 'Reportes',
            'description' => 'Ventas, ganancias, inventario valorizado y compras.',
            'actions' => ['ver'],
        ],
    ],

    // Roles que se crean la primera vez (php artisan permissions:sync). Después se editan desde el panel.
    // '*' = todos los permisos.
    'defaults' => [
        'Administrador' => ['*'],
        'Supervisor' => ['usuarios.ver'],
        'Operador' => [],
        'Encargado' => [
            'sucursales.ver', 'productos.ver', 'productos.crear', 'productos.editar',
            'proveedores.ver', 'proveedores.crear', 'proveedores.editar',
            'clientes.ver', 'clientes.crear', 'clientes.editar',
            'compras.ver', 'compras.crear', 'compras.anular',
            'inventario.ver', 'inventario.ajustar',
            'ventas.ver', 'ventas.crear', 'ventas.anular', 'ventas.descontar',
            'caja.ver', 'caja.operar', 'caja.aprobar', 'reportes.ver',
        ],
        'Cajero' => [
            'productos.ver', 'clientes.ver', 'clientes.crear',
            'ventas.ver', 'ventas.crear',
            'caja.ver', 'caja.operar',
        ],
        'Almacenero' => [
            'productos.ver', 'proveedores.ver',
            'compras.ver', 'compras.crear',
            'inventario.ver', 'inventario.ajustar',
        ],
    ],

];
