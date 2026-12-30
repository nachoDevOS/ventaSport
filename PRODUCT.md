# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Personal de tiendas de ropa deportiva, no técnico:
- **Cajero**: vende con el cliente al frente; necesita velocidad, teclado y lector de código de barras.
- **Almacenero**: registra compras, ajustes y traspasos.
- **Encargado**: supervisa ventas, cierres de caja, stock y ganancias.
- **Administrador**: gestiona usuarios, roles, sucursales y cajas.

## Product Purpose
VentaSport controla el inventario y las ventas de uniformes y accesorios deportivos. Responde tres preguntas: qué hay (por talla, color y sucursal), qué se vendió y si el dinero de la caja cuadra.

## Positioning
Sistema interno de tienda pensado para mercadería con tallas y colores, con el mismo punto de venta probado en los otros sistemas del desarrollador.

## Operating Context
- Mostrador y almacén en PCs de escritorio, muchas horas al día; también se consulta desde el celular.
- Interfaz en español, moneda boliviana (Bs), hora de La Paz.
- Varias sucursales. Quien tiene una sucursal asignada solo ve y vende en ella.
- Modo claro y oscuro con selector (claro / oscuro / sistema).
- Un rol por usuario y permisos `modulo.accion` desde config/roles.php. Roles iniciales: Super Admin, Administrador, Encargado, Cajero, Almacenero, Supervisor, Operador.

## Capabilities and Constraints
- Punto de venta, ventas, caja, inventario con kardex, compras, productos con variantes, catálogos, clientes, reportes, usuarios y roles.
- Cobro en efectivo, QR o mixto. El QR se registra a mano: no hay conexión con el banco.
- La caja abre y cierra con un monto general, sin conteo de billetes.
- El ticket es un comprobante interno, no una factura del SIAT.
- Nada se borra físicamente: eliminación lógica y registro de quién hizo cada cosa.
- Fuera de alcance hoy: crédito o apartado, uniformes personalizados (nombre y número), cambios de talla, promociones por temporada, catálogo público.
- Componentes UI estilo shadcn en `resources/js/components/ui`.

## Brand Commitments
- Tipografía: Instrument Sans en textos y títulos, Share Tech Mono en el ticket impreso. Se cambian en `resources/css/app.css` y `resources/views/app.blade.php`.
- Paleta: corporativo azul (elegida por el usuario 2026-10-28). Menú lateral azul marino #0B1B33 también en modo claro, primario azul #0D6EFD, fondo gris perla #F4F6F9 con tarjetas blancas. Modo oscuro negro neutro (sin tinte azul), azul solo como acento. Sin degradados ni brillos decorativos. Tokens en `resources/css/app.css`.
- Nombre del producto: VentaSport (`APP_NAME` del .env, `components/shared/app-logo.tsx` y `config/seo.php`).

## Evidence on Hand
Solo datos de demo generados por seeder (`php artisan db:seed`). No hay clientes, testimonios ni métricas reales; no inventarlos.

## Product Principles
1. Legible antes que llamativo: se usa horas; el contraste y la densidad sirven al trabajo.
2. La venta primero: en el mostrador, menos clics y teclado siempre disponible.
3. Los números tienen que cuadrar: stock, costo y caja salen de movimientos registrados, nunca de un número editado a mano.
4. Patrones repetibles: cada pantalla nueva copia la estructura de las que ya existen.
