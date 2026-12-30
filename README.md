# VentaSport

Control de inventario y ventas para tiendas de **uniformes y accesorios deportivos**: catálogo por talla y color,
stock por sucursal, compras, punto de venta con cobro en efectivo, QR o mixto, caja y reportes.

Hecho con Laravel 12 (PHP 8.3), Inertia v2, React 19, TypeScript y Tailwind CSS v4.

- **[GUIA.md](GUIA.md)**: cómo está armado el código, reglas del negocio y cómo agregar pantallas.
- **[PRODUCT.md](PRODUCT.md)**: para quién es el sistema y qué decisiones de diseño respeta.

## Qué incluye

| Módulo | Qué hace |
|---|---|
| **Punto de venta** | Buscador por nombre, equipo, SKU o código de barras; carrito por talla y color; efectivo, QR o mixto; descuento general; ticket imprimible. |
| **Ventas** | Historial con filtros, detalle, reimpresión y anulación (devuelve el stock). |
| **Caja** | Apertura y cierre con **un solo monto** (sin contar billetes), ingresos y egresos, revisión de diferencias. |
| **Inventario** | Stock por sucursal, stock bajo, ajustes, traspasos y kardex de cada variante. |
| **Compras** | Ingreso de mercadería por talla y color; actualiza stock y costo promedio. |
| **Productos** | Uniformes (con tallas y colores) y accesorios; foto, SKU, código de barras y precio por variante. |
| **Catálogos** | Categorías, marcas, tallas, colores, proveedores, clientes, sucursales y cajas. |
| **Reportes y dashboard** | Ventas, ganancia, productos más vendidos e inventario valorizado. Cada rol ve solo lo suyo. |
| **Usuarios y roles** | Un rol por usuario y permisos editables desde el panel. |

## Instalación

Necesitas PHP 8.3, Composer, Node 20 o superior y MySQL.

```bash
composer install
npm install
cp .env.example .env
php artisan key:generate
```

Crea la base de datos `ventasport`, revisa los datos `DB_*` del `.env` y sigue:

```bash
php artisan migrate --seed   # tablas, roles y tienda de ejemplo
php artisan storage:link     # para que se vean las fotos de los productos
npm run build
php artisan serve
```

Para desarrollar, `composer dev` levanta Laravel, la cola, los logs y Vite juntos.
Si el puerto 8000 está ocupado: `php artisan serve --port=8077` y, en otra terminal, `npm run dev`.

### Variables del `.env` que importan

| Variable | Para qué |
|---|---|
| `APP_TIMEZONE` | Zona horaria de ventas y cierres (`America/La_Paz`). |
| `FILESYSTEM_DISK` | `public` guarda las fotos en este servidor; `s3` en un almacenamiento externo (`AWS_*`). |
| `GOOGLE_MAPS_API_KEY` | Opcional: mapa para ubicar clientes. Sin ella se escriben las coordenadas. |

## Usuarios de ejemplo

Los crea `migrate --seed`. Todos usan la contraseña `password`.

| Correo | Rol | Sucursal |
|---|---|---|
| `admin@admin.com` | Super Admin | Todas |
| `encargado@admin.com` | Encargado | Todas |
| `cajero@admin.com` | Cajero | Tienda Central |
| `cajero.norte@admin.com` | Cajero | Tienda Norte |
| `almacen@admin.com` | Almacenero | Todas |

### Antes de producción

> ⚠️ No cargues los datos de ejemplo: sus contraseñas son públicas. Si ya los cargaste, cámbialas y desactiva las cuentas
> que no uses.

1. Pon `APP_ENV=production` y `APP_DEBUG=false` en el `.env`.
2. Corre `php artisan migrate --force`, sin `--seed`. Los roles y permisos se crean igual.
3. Crea tu cuenta desde `/register`. Entra con el rol Operador, que no puede hacer nada todavía.
4. Dale acceso total, con tu correo:

   ```bash
   php artisan tinker --execute 'App\Models\User::firstWhere("email", "tu@correo.com")->syncRoles(["Super Admin"]);'
   ```

## Ajustes del negocio

En [`config/tienda.php`](config/tienda.php):

| Clave | Valor | Qué cambia |
|---|---|---|
| `payment_methods` | efectivo, qr | Formas de pago. Mixto es una venta con las dos. |
| `cash_difference_limit` | 10 | Diferencia de cierre (Bs) desde la que otra persona debe aprobarlo. |
| `show_expected_cash` | true | `false` = cierre ciego: el cajero no ve cuánto debería haber. |
| `discount_limit` | 20 | Descuento máximo de una venta, en % del subtotal. |

## Pruebas y calidad

```bash
php artisan test               # todas (usan SQLite en memoria: no tocan tu base de datos)
php artisan test tests/Unit    # solo unitarias
vendor/bin/pint                # formato PHP
npx tsc --noEmit               # tipos
npx eslint resources/js        # reglas de React
npm run format                 # formato TypeScript
```
