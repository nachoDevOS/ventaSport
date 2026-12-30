# Guía de VentaSport (para empezar desde cero)

Esta guía explica **cómo está armado el sistema**, **qué reglas del negocio cumple** y **cómo agregar una pantalla nueva**.
Para instalarlo, mira el [README](README.md).

- Si nunca tocaste el proyecto: lee las secciones 1 a 5 en orden.
- Si quieres saber cómo funcionan ventas, caja, inventario y compras: ve a la **sección 9**.

---

## 1. Las 4 piezas del proyecto

| Pieza | Qué hace | Dónde vive |
|---|---|---|
| **Laravel** (PHP) | El "cerebro": rutas, base de datos, login, permisos, validaciones. | `app/`, `routes/`, `database/` |
| **React** (TypeScript) | La "cara": lo que el usuario ve y toca en el navegador. | `resources/js/` |
| **Inertia** | El "puente": Laravel le pasa datos a React **sin que tengas que crear una API**. | (está en ambos lados) |
| **Tailwind CSS** | Los estilos. En vez de escribir CSS, pones clases como `p-4`, `rounded-xl`, `text-cyan-500`. | `resources/css/app.css` + `className="..."` |

> **TypeScript** = JavaScript con "tipos". Los archivos `.tsx` son componentes React escritos en TypeScript.
> Los tipos te avisan errores antes de abrir el navegador (ej: escribir `user.nmae` en vez de `user.name`).

---

## 2. Cómo viaja una página (lo más importante)

Cuando entras a `http://127.0.0.1:8000/dashboard` pasa esto:

```
 Navegador                 Laravel (PHP)                                  React (TSX)
 ─────────                 ─────────────                                  ───────────
 /dashboard  ──►  1. routes/admin.php
                     Route::get('dashboard', DashboardController::class)
                                │
                                ▼
                  2. app/Http/Controllers/Admin/DashboardController.php
                     consulta la base de datos y hace:
                     Inertia::render('admin/dashboard', [ 'stats' => ..., ... ])
                                │   "admin/dashboard" = ruta del archivo de la página
                                ▼
                                                              3. resources/js/pages/admin/dashboard.tsx
                                                                 recibe esos datos como "props":
                                                                 function Dashboard({ stats, ... })
                                                                 y dibuja la pantalla.
```

**Regla de oro:** `Inertia::render('admin/users/index', ...)` abre el archivo `resources/js/pages/admin/users/index.tsx`.

---

## 3. Mapa de carpetas

Todo el sistema es un **panel interno con login** (carpetas `admin`). La dirección `/` manda directo al panel.
Lo que también usan las pantallas de login (logo, avisos, campo de contraseña…) va en carpetas **compartidas** (`shared`).

### Backend (Laravel)

```
app/
├── Http/
│   ├── Controllers/Admin/              → un controlador por módulo. Reciben la petición y eligen la página de React
│   │   ├── SaleController.php          → punto de venta, historial y anulación
│   │   ├── CashController.php          → abrir, movimientos, cerrar, turnos y aprobación
│   │   ├── InventoryController.php     → stock, ajustes, traspasos y kardex
│   │   ├── PurchaseController.php      → compras
│   │   ├── ProductController.php       → productos y sus variantes
│   │   ├── ResourceController.php      → ⭐ base de los catálogos simples (Category, Brand, Size, Color,
│   │   │                                 Supplier, Branch y CashRegister la heredan)
│   │   ├── ReportController.php · DashboardController.php
│   │   ├── CustomerController.php · UserController.php · RoleController.php
│   │   └── Settings/                   → perfil y contraseña del usuario logueado
│   ├── Controllers/Auth/               → login, registro, recuperar contraseña
│   ├── Requests/                       → VALIDACIÓN de formularios (Form Requests)
│   └── Middleware/HandleInertiaRequests.php → datos que reciben TODAS las páginas (usuario, permisos, caja, avisos)
├── Services/                           → ⭐ REGLAS DEL NEGOCIO (ver sección 9)
│   ├── SaleService.php                 → vender y anular
│   ├── CashService.php                 → turnos de caja
│   ├── InventoryService.php            → ÚNICO lugar que cambia el stock
│   ├── PurchaseService.php             → compras y su anulación
│   ├── ProductService.php              → guardar producto + variantes, buscador del punto de venta
│   └── DashboardMetrics.php            → números del dashboard
├── Exceptions/BusinessException.php    → "no se puede porque…": el mensaje le llega al usuario
├── Models/                             → una clase por tabla
│   └── Concerns/Auditable.php          → ⭐ REGLA: eliminación lógica + quién registró / quién eliminó
├── Policies/UserPolicy.php             → no eliminarse a sí mismo, solo un Super Admin toca a otro
├── Support/PermissionCatalog.php       → lee el catálogo de permisos
├── Console/Commands/SyncPermissions.php → php artisan permissions:sync (catálogo → base de datos)
└── Providers/AppServiceProvider.php    → Super Admin con acceso total + $table->auditable()

bootstrap/app.php  → páginas de error con diseño (403, 404, 500) y sesión expirada (419)
config/tienda.php  → ⭐ AJUSTES DEL NEGOCIO: formas de pago, límites de caja y descuento
config/roles.php   → ⭐ CATÁLOGO DE PERMISOS: módulos, acciones y roles iniciales (ver sección 8)
lang/es/           → traducciones al español de Laravel

routes/
├── web.php        → "/" → manda al panel + carga las otras dos
├── admin.php      → rutas del panel. Cada una pide su permiso: ->middleware('can:ventas.crear')
└── auth.php       → login / registro / recuperar contraseña

database/
├── migrations/    → estructura de las tablas
├── factories/     → datos inventados para las pruebas
└── seeders/       → DatabaseSeeder (admin y usuarios) · CustomerSeeder · StoreSeeder (tienda de ejemplo)

tests/
├── Unit/          → piezas sueltas, sin base de datos (nombre de variantes, catálogo de permisos)
└── Feature/
    ├── Store/     → ventas, caja, inventario, compras, catálogo, reportes
    ├── Admin/     → usuarios, roles, clientes, ajustes
    └── Auth/      → login y registro
```

### Frontend (React) — `resources/js/`

```
resources/js/
├── app.tsx                  → punto de entrada: arranca React. Casi nunca se toca.
│
├── pages/                   → 📄 PANTALLAS. Una por cada Inertia::render(...)
│   ├── admin/
│   │   ├── dashboard.tsx
│   │   ├── sales/           (pos = punto de venta · index = historial · show = detalle)
│   │   ├── cash/            (index = mi caja · sessions = turnos · show = un turno · register = una caja)
│   │   ├── inventory/       (index = stock · show = kardex)
│   │   ├── purchases/       (index · create · show)
│   │   ├── products/        (index · form = crear y editar · show)
│   │   ├── resources/       (index = UNA pantalla para todos los catálogos simples)
│   │   ├── reports/ · customers/ · users/ · roles/ · settings/
│   ├── auth/                → login, register, forgot-password…
│   └── error.tsx            → página de error 403 / 404 / 500
│
├── components/              → 🧩 PIEZAS que se usan para armar las pantallas
│   ├── ui/                  → piezas básicas: Button, Input, Dialog, Select... (shadcn/ui, no se modifican)
│   ├── shared/              → logo, avisos, paginación, campo de contraseña, error de un campo
│   └── admin/
│       ├── layout/          → menú lateral, barra superior, buscador Ctrl+K, menú del usuario
│       ├── common/          → título de página, tablas, filtros, confirmaciones, cantidades, fotos…
│       └── <seccion>/       → piezas de una sola sección (sales, cash, products, inventory…)
│
├── layouts/                 → 🖼️ MARCOS que envuelven las páginas (panel, ajustes, login)
├── hooks/                   → 🪝 lógica reutilizable (use-can = permisos · use-filters = filtros de tablas)
├── lib/                     → 🔧 utilidades sin diseño (format.ts = fechas y dinero)
└── types/                   → 🏷️ "formas" de los datos (admin/store.ts = productos, ventas, caja…)
```

**¿Dónde pongo un archivo nuevo?** Pregúntate:

1. ¿Es una pantalla completa con URL propia? → `pages/admin/…`
2. ¿Es una pieza que solo usa una sección? → `components/admin/<seccion>/`
3. ¿La usan varias secciones del panel? → `components/admin/common/`
4. ¿La usan también las pantallas de login? → `components/shared/`
5. ¿Es una función sin diseño (cálculos, formatos)? → `lib/`
6. ¿Es una regla del negocio (stock, dinero)? → `app/Services/`, nunca en React

**Regla para no repetir código:** antes de crear una pieza, busca si ya existe en `components/shared/`
o `components/admin/common/`. Si vas a copiar y pegar algo, muévelo a una de esas carpetas y úsalo desde ahí.

---

## 4. Conceptos de React que vas a ver en el código

### Componente
Una función que devuelve "HTML" (se llama **JSX**). Su nombre empieza con mayúscula.

```tsx
export function Saludo() {
    return <h1 className="text-2xl font-bold">Hola</h1>;
}
```

Se usa como si fuera una etiqueta: `<Saludo />`.

### Props (datos que recibe un componente)
Como los parámetros de una función.

```tsx
export function Saludo({ nombre }: { nombre: string }) {
    return <h1>Hola, {nombre}</h1>;   // las llaves { } meten JavaScript dentro del JSX
}

<Saludo nombre="Ana" />   // → Hola, Ana
```

Ejemplo real: [`components/admin/dashboard/stat-card.tsx`](resources/js/components/admin/dashboard/stat-card.tsx) recibe una lista de indicadores (`label`, `value`, `hint`...)
y en [`pages/admin/dashboard.tsx`](resources/js/pages/admin/dashboard.tsx) se usa con 4 indicadores distintos.

### Estado (`useState`)
Datos que **cambian mientras usas la pantalla**. Cuando cambian, React vuelve a dibujar.

```tsx
const [abierto, setAbierto] = useState(false);   // valor inicial: false

<button onClick={() => setAbierto(true)}>Abrir</button>
{abierto && <p>¡Estoy abierto!</p>}             // solo se muestra si abierto es true
```

Ejemplo real: en [`pages/admin/users/index.tsx`](resources/js/pages/admin/users/index.tsx), `formOpen` controla si el modal "Nuevo usuario" está visible.

### `useEffect`
Código que se ejecuta **cuando algo cambia**. Ej: buscar 350 ms después de que dejas de escribir (está en la página de usuarios).

### Listas con `.map()`
Para repetir un elemento por cada dato:

```tsx
{users.map((user) => (
    <li key={user.id}>{user.name}</li>   // "key" es obligatorio y debe ser único
))}
```

### Hablar con Laravel desde React (Inertia)

| Quiero... | Uso |
|---|---|
| Ir a otra página | `<Link href={route('dashboard')}>Ir</Link>` |
| Enviar un formulario | `const { data, setData, post } = useForm({...}); post(route('admin.users.store'))` |
| Recargar con filtros | `router.get(route('admin.users.index'), { search: 'ana' })` |
| Leer el usuario logueado | `const { auth } = usePage<SharedData>().props;` |

`route('nombre')` usa los **nombres** de `routes/admin.php` (`->name('dashboard')`), igual que en Laravel.

---

## 5. Receta: agregar una pantalla nueva (ejemplo "Devoluciones")

**Paso 0 — Permisos** en `config/roles.php` (sección `modules`), y luego `php artisan permissions:sync`:

```php
'devoluciones' => [
    'label' => 'Devoluciones',
    'description' => 'Cambios y devoluciones de clientes.',
    'actions' => ['ver', 'crear'],
],
```

**Paso 1 — Ruta** en `routes/admin.php`, dentro del grupo `auth`, pidiendo el permiso:

```php
Route::get('devoluciones', [DevolucionController::class, 'index'])->name('devoluciones.index')->middleware('can:devoluciones.ver');
```

**Paso 2 — Controlador**: `php artisan make:controller Admin/DevolucionController`

```php
public function index(): Response
{
    return Inertia::render('admin/devoluciones/index', [
        'total' => Sale::count(),
    ]);
}
```

**Paso 3 — Página** `resources/js/pages/admin/devoluciones/index.tsx`:

```tsx
import { PageHeader } from '@/components/admin/common/page-header';
import AdminLayout from '@/layouts/admin/admin-layout';
import { Head } from '@inertiajs/react';

export default function Devoluciones({ total }: { total: number }) {
    return (
        <AdminLayout breadcrumbs={[{ title: 'Devoluciones', href: '/devoluciones' }]}>
            <Head title="Devoluciones" />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader title="Devoluciones" description="Cambios y devoluciones" />
                <div className="surface rounded-xl p-6">Total de ventas: {total}</div>
            </div>
        </AdminLayout>
    );
}
```

Si la pantalla necesita piezas propias, créalas en `resources/js/components/admin/devoluciones/`.

**Paso 4 — Menú**: agrégala en `resources/js/components/admin/layout/admin-sidebar.tsx` (lista `mainNavItems`):

```tsx
// permission: la opción solo aparece para quien lo tiene. Íconos: https://lucide.dev/icons
{ title: 'Devoluciones', url: '/devoluciones', icon: Undo2, permission: 'devoluciones.ver' },
```

**Paso 5 — Rol**: entra a **Administración → Roles y permisos** y marca "Devoluciones" en los roles que lo deben ver.

Listo. Si `npm run dev` está corriendo, el navegador se actualiza solo.

---

## 6. Estilos y colores

- **Colores de la marca y modo claro/oscuro**: `resources/css/app.css` (bloques `:root` = claro y `.dark` = oscuro).
- **Clases propias** (también en `app.css`):

| Clase | Efecto |
|---|---|
| `surface` | tarjeta / panel: fondo, borde fino y sombra suave (se adapta a claro y oscuro) |
| `btn-brand` | botón principal azul de la marca |
| `font-display` | tipografía Instrument Sans apenas más apretada, para títulos |
| `num` | números alineados (tablas e indicadores) |
| `nav-item` | efectos de las opciones del menú lateral |
| `btn-icon` + `btn-icon-primary` / `-success` / `-warning` / `-danger` | botón de solo ícono con color; al pasar el mouse un fondo suave crece desde el centro (acciones de tablas) |

- **Imagen de fondo del menú lateral**: `public/images/sidebar-bg.svg` (se cambia en `app.css`).
- **Logo y nombre**: `components/shared/app-logo.tsx` (`LOGO_SRC` y `APP_NAME`).
- **Vista previa al compartir el enlace** (título, texto e imagen): `config/seo.php`.
- `dark:` delante de una clase = solo en modo oscuro. Ej: `text-blue-700 dark:text-blue-300`.

---

## 7. Cómo está hecho "profesional" (y cómo reutilizarlo)

### Validación → Form Requests
Las reglas de un formulario no van en el controlador sino en su propia clase (`app/Http/Requests/`).
Si los datos están mal, Laravel responde con los errores **antes** de entrar al controlador.

```bash
php artisan make:request Admin/StoreProductoRequest
```

### Permisos → roles (Spatie) + Policies
Hay dos niveles (todo explicado en la **sección 8**):

1. **Permisos del rol** (`usuarios.editar`, `roles.ver`…): se marcan en la pantalla de Roles.
2. **Reglas que valen para todos** en `app/Policies/`. Ej: nadie puede eliminarse a sí mismo.

```php
$request->user()->can('usuarios.editar');  // ¿su rol tiene ese permiso?
$request->user()->can('delete', $user);    // pregunta a UserPolicy (permiso + reglas)
Gate::inspect('delete', $user)->message(); // el motivo si no puede
```

### REGLA DEL SISTEMA: nada se borra → eliminación lógica + quién registró / quién eliminó
En VentaSport **ningún dato se borra de la base de datos**. "Eliminar" solo marca el registro con `deleted_at`.
Además, **toda tabla** tiene estas columnas, que se llenan solas:

| Columna | Qué guarda |
|---|---|
| `registerUser_id` | id del usuario que registró el dato (null = sistema / seeder / autoregistro) |
| `registerRole` | rol que tenía ese usuario al registrarlo |
| `deleteUser_id` | id del usuario que lo eliminó |
| `deleteRole` | rol que tenía ese usuario al eliminarlo |
| `deleted_at` | fecha de eliminación (null = vigente) |

Para una tabla nueva (ej: productos) solo hay que hacer dos cosas — `php artisan make:model Producto -m` ya las trae puestas (ver `stubs/`):

```php
// 1. En la migración
Schema::create('productos', function (Blueprint $table) {
    $table->id();
    // ...columnas...
    $table->timestamps();
    $table->auditable(); // registerUser_id, registerRole, deleteUser_id, deleteRole, deleted_at
});

// 2. En el modelo
class Producto extends Model
{
    use Auditable; // App\Models\Concerns\Auditable
}
```

Y se usa normal:

```php
Producto::create([...]);      // guarda quién lo registró
$producto->delete();          // NO borra: guarda deleted_at y quién lo eliminó
$producto->restore();         // lo recupera
Producto::all();              // solo los vigentes · withTrashed() = todos · onlyTrashed() = solo eliminados
$producto->forceDelete();     // PROHIBIDO: lanza una excepción
```

**Prohibido:** `forceDelete()`, `DB::table(...)->delete()`, `truncate()` o SQL `DELETE`.
Elimina siempre registro por registro (`$modelo->delete()`): el borrado masivo `Producto::where(...)->delete()`
también es lógico pero **no** guarda quién lo eliminó.
**Ojo con los `unique`** (ej: email): un registro eliminado sigue ocupando su valor, así que no se puede volver a crear igual.
El test `tests/Feature/SoftDeleteRuleTest.php` falla si alguna tabla o modelo no cumple la regla.

### Tablas con paginación del servidor
Las tablas **nunca traen todos los registros**: Laravel devuelve solo la página que se ve
(`->paginate($this->perPage($request))`), y la búsqueda y los filtros también se hacen en la base de datos.
Así el sistema va igual de rápido con 50 registros o con 500.000.

- **"Mostrar N registros"** (10, 15, 25, 50, 100): `perPage()` en `app/Http/Controllers/Controller.php`.
  Solo acepta esos valores, así nadie puede pedir `?per_page=100000`.
- **Buscador**: busca al presionar **Enter** o tras **3 segundos** sin escribir (no con cada letra). Se cambia en `SEARCH_DELAY`.
- **Barra de arriba de la tabla** (Mostrar + filtros a la izquierda, buscador a la derecha):
  `components/admin/common/table-toolbar.tsx`. Para una tabla nueva, úsala igual que en `users-toolbar.tsx`.
- **Paginación de abajo** (1, 2, 3…): `components/shared/pagination.tsx`.


### Mensajes en español
`lang/es/` tiene las traducciones oficiales (paquete `laravel-lang`). Para traducir el nombre de un campo
propio en un Form Request usa `attributes()` (ej: `'role' => 'rol'`).

### Páginas de error
`resources/js/pages/error.tsx`. En **local** los errores 500 muestran el detalle técnico de Laravel (para poder arreglarlos);
en **producción** (`APP_DEBUG=false`) se muestra la página con diseño.

---

## 8. Roles y permisos

Se usa el paquete [spatie/laravel-permission](https://spatie.be/docs/laravel-permission). La idea:

```
USUARIO ──tiene UN──► ROL ──tiene VARIOS──► PERMISOS
Ana                   Supervisor            usuarios.ver
```

### Los permisos salen de un catálogo: `config/roles.php`

Cada permiso es **módulo.acción**. El catálogo dice qué módulos existen y qué acciones tiene cada uno:

| Módulo | Acciones | Detalle |
|---|---|---|
| `usuarios` | ver, crear, editar, eliminar | editar incluye activar y desactivar |
| `roles` | ver, crear, editar, eliminar | |
| `clientes` | ver, crear, editar, eliminar | |
| `sucursales` | ver, crear, editar, eliminar | |
| `productos` | ver, crear, editar, eliminar | incluye categorías, marcas, tallas y colores |
| `proveedores` | ver, crear, editar, eliminar | |
| `compras` | ver, crear, anular | |
| `inventario` | ver, ajustar | |
| `ventas` | ver, crear, anular, descontar, aprobar | aprobar = vender con descuento por debajo del costo |
| `caja` | ver, operar, aprobar, editar | operar = abrir y cerrar · aprobar = revisar diferencias · editar = registrar cajas |
| `reportes` | ver | |

El **Dashboard** y **Mis ajustes** no piden permiso: los ve cualquiera que inicie sesión.

Después de cambiar el catálogo corre:

```bash
php artisan permissions:sync   # crea los permisos nuevos y elimina (lógicamente) los que quitaste
```

### Roles iniciales

| Rol | Qué puede hacer |
|---|---|
| **Super Admin** | TODO, siempre. No se puede editar ni eliminar. Solo otro Super Admin puede tocar su cuenta o dar este rol. |
| **Administrador** | Todos los permisos (pero se pueden quitar desde la pantalla de Roles). |
| **Encargado** | Lleva la tienda: productos, compras, inventario, ventas con descuento y anulación, aprobar cajas y reportes. |
| **Cajero** | Vende, opera su caja, ve productos y registra clientes. |
| **Almacenero** | Registra compras, ajusta inventario y ve productos y proveedores. |
| **Supervisor** | Ver usuarios. |
| **Operador** | Solo dashboard y sus ajustes. Es el rol de quien se registra solo (`default_role`). |

Se crean una sola vez (`permissions:sync`). Después se cambian desde **Administración → Roles y permisos**:
crear roles nuevos (ej: "Vendedor"), marcar sus permisos en la tabla de casillas, y eliminar los que no tengan usuarios.

### Dónde se revisan los permisos

| Capa | Archivo | Qué hace |
|---|---|---|
| **Rutas** (seguridad real) | `routes/admin.php` | `->middleware('can:usuarios.ver')`: sin permiso → página 403 |
| **Reglas extra** | `app/Policies/UserPolicy.php` | no eliminarse a sí mismo, proteger al Super Admin |
| **Formularios** | `app/Http/Requests/Admin/*` | no cambiarse el propio rol, solo roles que existen |
| **Super Admin** | `app/Providers/AppServiceProvider.php` | `Gate::before`: le da todos los permisos del catálogo |
| **React** (solo esconder) | `hooks/use-can.ts` | `can('usuarios.crear')` oculta botones y opciones del menú |

> ⚠️ **Esconder un botón en React NO es seguridad.** La seguridad la ponen las rutas de Laravel.
> Siempre que agregues una ruta, ponle su `->middleware('can:...')`.

### En React

```tsx
import { useCan } from '@/hooks/use-can';

const can = useCan();
{can('usuarios.crear') && <Button>Nuevo usuario</Button>}
```

En el menú lateral y en el buscador (Ctrl+K) basta con poner `permission: 'modulo.accion'` en la opción.

### En Laravel

```php
$user->role;                         // "Supervisor"
$user->can('usuarios.editar');       // true / false
$user->syncRoles(['Operador']);      // cambiarle el rol (cada usuario tiene uno solo)
$user->isSuperAdmin();               // true / false
User::factory()->withRole('Supervisor')->create();   // en pruebas
```

---

## 9. Cómo funciona el negocio

Las reglas viven en `app/Services/`. Los controladores solo validan y llaman; React solo muestra.
Cada operación corre en una **transacción**: o se guarda completa, o no se guarda nada.
Cuando algo no se puede, el servicio lanza una `BusinessException` y el usuario lee el motivo.

### Las tablas

```
PRODUCTO (Camiseta titular)            SUCURSAL ──► CAJA ──► TURNO DE CAJA ──► MOVIMIENTOS
   └─► VARIANTE (M / Rojo)                 │                      │            (ingreso / egreso)
         precio, SKU, código               │                      └─► VENTA ──► ÍTEMS (variante, cantidad, precio, costo)
           └─► STOCK (uno por sucursal) ◄──┘                             └────► PAGOS (efectivo / qr)
                 └─► KARDEX (cada entrada y salida)
PROVEEDOR ──► COMPRA ──► ÍTEMS (variante, cantidad, costo)
```

- Un **uniforme** tiene una variante por cada talla y color. Un **accesorio** (balón, canilleras) tiene una sola.
- El precio, el SKU y el código de barras son **de la variante**. Si no escribes el SKU, se genera solo.
- El stock es de **variante + sucursal**. No existe "el stock del producto": es la suma de sus variantes.

### Inventario (`InventoryService`)

Es el **único** lugar que cambia el stock. Cada cambio deja una fila en el kardex (`stock_movements`) con cantidad, costo,
saldo, motivo y quién lo hizo. Nunca edites `stocks` a mano.

| Operación | Stock | Costo promedio |
|---|---|---|
| Compra | sube | se promedia con lo que ya había |
| Venta | baja | no cambia |
| Anular venta | sube | vuelve con el costo con el que salió |
| Anular compra | baja | sale también su costo |
| Ajuste | sube o baja | no cambia, salvo que una entrada traiga su propio costo |
| Traspaso | baja en una sucursal, sube en la otra | viaja con las unidades |

Costo promedio, por ejemplo: hay 10 a Bs 50 y entran 10 a Bs 70 → 20 a Bs 60.
El stock nunca queda negativo: si no alcanza, la operación se rechaza.

### Punto de venta (`SaleService`)

1. El cajero necesita **su caja abierta**. El stock sale de la sucursal de esa caja.
2. Busca por nombre, equipo, color, SKU o código de barras. `3*balón` agrega 3 unidades. Al leer un código
   de barras entra directo la variante exacta; al elegir un uniforme se abre la ventana de tallas y colores.
3. **F2** vuelve al buscador y **F4** va al cobro. El carrito sobrevive a recargar la página.
4. Se cobra en **efectivo** (calcula el cambio), **QR** (con N° de operación opcional) o **mixto**: al escribir el efectivo,
   el QR se completa solo con lo que falta, y al revés. En mixto las dos partes suman justo el total, sin cambio.
   Si después cambia el carrito o el descuento, el efectivo se queda y el QR se ajusta.
5. Al guardar se descuenta el stock y sale el ticket.

Reglas que se revisan en el servidor, aunque alguien manipule el navegador:

- El precio sale **siempre del catálogo**.
- El QR no puede superar el total: el cambio solo se da en efectivo.
- El descuento pide permiso (`ventas.descontar`), motivo y no pasa del tope (`discount_limit`).
  Si deja la venta por debajo del costo, hace falta `ventas.aprobar`.
- Una venta se anula solo mientras **su turno de caja siga abierto** y quede efectivo para devolver.

### Caja (`CashService`)

```
abrir con un monto ──► vender / ingresos / egresos ──► cerrar con un monto ──► cerrado
                                                              │
                                       diferencia > límite ───┴──► pendiente ──► otra persona aprueba ──► cerrado
```

- **Sin conteo de billetes**: se escribe un solo monto general al abrir y otro al cerrar.
- Efectivo esperado = apertura + ventas en efectivo + ingresos − egresos. **El QR va aparte**: no está en el cajón.
- Una caja tiene un solo turno abierto, y cada cajero también.
- Si la diferencia pasa de `cash_difference_limit`, hay que explicarla y **otra persona** con `caja.aprobar` la revisa.

### Compras (`PurchaseService`)

Una compra registrada entra al stock en el momento. Se puede anular solo si la sucursal todavía tiene esas unidades.

### Sucursales

Un usuario **con** sucursal asignada solo ve y opera en ella. Un usuario **sin** sucursal ve todas.
Se asigna en **Administración → Usuarios**.

---

## 10. Cómo leer los comentarios del código

Todos los archivos propios del proyecto están comentados en español con el mismo formato:

```tsx
/**
 * Arriba de cada archivo: QUÉ es y DÓNDE se usa.
 */

/** Arriba de cada función o componente: qué hace (y a veces un ejemplo de uso). */
export function RoleBadge({ role }) { ... }

// Dentro del código: POR QUÉ una línea está así.
const isEdit = user !== null;

{/* Dentro del JSX (el "HTML" de React) los comentarios van entre llaves */}
```

En PHP es igual: `/** ... */` arriba de cada clase o método y `// ...` en las líneas importantes.
Cada método de controlador dice su **ruta** (ej: `GET /admin/users`) y qué página de React abre.

**Recorrido recomendado** para entender un módulo completo (ej: usuarios):

1. `routes/admin.php` → qué URLs existen
2. `app/Http/Controllers/Admin/UserController.php` → qué datos se preparan
3. `resources/js/pages/admin/users/index.tsx` → cómo se arma la pantalla
4. `resources/js/components/admin/users/*` → cada pieza por separado

> `components/ui/` no está comentado porque es una librería (shadcn/ui). Lee su [README](resources/js/components/ui/README.md).

---

## 11. Pruebas

Las pruebas usan una base SQLite **en memoria**: no tocan tus datos.

| Carpeta | Qué cuida |
|---|---|
| `tests/Unit` | nombre y clave de las variantes, catálogo de permisos |
| `tests/Feature/Store` | ventas, caja, inventario, compras, productos, buscador, reportes |
| `tests/Feature/Admin` | usuarios, roles, clientes, ajustes |
| `tests/Feature/SoftDeleteRuleTest.php` | que ninguna tabla o modelo rompa la regla de eliminación lógica |

```bash
php artisan test                                  # todas
php artisan test tests/Feature/Store/SaleTest.php # un archivo
php artisan test --filter=mixed_sale              # una prueba por su nombre
```

`tests/Feature/Store/StoreHelpers.php` tiene atajos para armar una tienda en una prueba (sucursal, caja abierta, producto con stock).

---

## 12. Comandos del día a día

```bash
composer dev               # levanta TODO (Laravel + Vite + logs) → http://127.0.0.1:8000
                           # ⚠️ en tu PC el 8000 lo usa otra app (SIAT): usa en su lugar
                           #    php artisan serve --port=8077   y en otra terminal   npm run dev
npm run build              # compila el frontend para producción
php artisan test           # corre las pruebas
php artisan migrate --seed # crea tablas + roles + tienda de ejemplo (usuarios en el README)
php artisan permissions:sync # después de cambiar config/roles.php (módulos y acciones)
npx tsc --noEmit           # revisa errores de TypeScript
npm run format             # ordena el formato del código (Prettier)
```

> ⚠️ Antes de subir a producción lee el aviso de "Usuarios de ejemplo" del [README](README.md).
