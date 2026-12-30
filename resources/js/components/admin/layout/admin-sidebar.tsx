/**
 * MENÚ LATERAL del panel. Para agregar una opción, súmala a una de estas listas.
 * Íconos disponibles: https://lucide.dev/icons
 *
 * permission: la opción solo aparece para quien tiene ese permiso (config/roles.php).
 * Si un grupo se queda sin opciones visibles, el grupo entero no se muestra.
 */
import { NavMain } from '@/components/admin/layout/nav-main';
import { NavUser } from '@/components/admin/layout/nav-user';
import AppLogo from '@/components/shared/app-logo';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { type NavItem } from '@/types';
import { Link } from '@inertiajs/react';
import {
    Boxes,
    Building2,
    ChartColumn,
    Contact,
    History,
    LayoutGrid,
    Medal,
    Monitor,
    Palette,
    Receipt,
    Ruler,
    Settings,
    ShieldCheck,
    Shirt,
    ShoppingBag,
    ShoppingCart,
    SwatchBook,
    Tags,
    Truck,
    Users,
    Wallet,
} from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';

// Grupo "Plataforma": lo ve todo usuario logueado
const mainNavItems: NavItem[] = [
    {
        title: 'Dashboard',
        url: '/dashboard',
        icon: LayoutGrid,
    },
];

// Grupo "Ventas": lo de todos los días en el mostrador
const salesNavItems: NavItem[] = [
    { title: 'Punto de venta', url: '/admin/pos', icon: ShoppingCart, permission: 'ventas.crear' },
    { title: 'Ventas', url: '/admin/sales', icon: Receipt, permission: 'ventas.ver' },
    { title: 'Mi caja', url: '/admin/cash', icon: Wallet, permission: 'caja.operar' },
    { title: 'Turnos de caja', url: '/admin/cash/sessions', icon: History, permission: 'caja.ver' },
    { title: 'Clientes', url: '/admin/customers', icon: Contact, permission: 'clientes.ver' },
];

// Grupo "Inventario": qué se vende, cuánto hay y qué se compra
const stockNavItems: NavItem[] = [
    { title: 'Productos', url: '/admin/products', icon: Shirt, permission: 'productos.ver' },
    { title: 'Inventario', url: '/admin/inventory', icon: Boxes, permission: 'inventario.ver' },
    { title: 'Compras', url: '/admin/purchases', icon: ShoppingBag, permission: 'compras.ver' },
    { title: 'Proveedores', url: '/admin/suppliers', icon: Truck, permission: 'proveedores.ver' },
];

// Grupo "Catálogos": listas que usan los productos
const catalogNavItems: NavItem[] = [
    { title: 'Categorías', url: '/admin/categories', icon: Tags, permission: 'productos.ver' },
    { title: 'Marcas', url: '/admin/brands', icon: Medal, permission: 'productos.ver' },
    { title: 'Tallas', url: '/admin/sizes', icon: Ruler, permission: 'productos.ver' },
    { title: 'Colores', url: '/admin/colors', icon: SwatchBook, permission: 'productos.ver' },
];

// Grupo "Administración": cada opción pide su permiso
const adminNavItems: NavItem[] = [
    { title: 'Reportes', url: '/admin/reports', icon: ChartColumn, permission: 'reportes.ver' },
    { title: 'Sucursales', url: '/admin/branches', icon: Building2, permission: 'sucursales.ver' },
    { title: 'Cajas', url: '/admin/cash-registers', icon: Monitor, permission: 'caja.editar' },
    { title: 'Usuarios', url: '/admin/users', icon: Users, permission: 'usuarios.ver' },
    { title: 'Roles y permisos', url: '/admin/roles', icon: ShieldCheck, permission: 'roles.ver' },
];

// Enlaces de abajo del menú
const footerNavItems: NavItem[] = [
    {
        title: 'Mi perfil',
        url: '/settings/profile',
        icon: Settings,
    },
    {
        title: 'Apariencia',
        url: '/settings/appearance',
        icon: Palette,
    },
];

// Posición del scroll del menú. Vive fuera del componente porque el menú se vuelve a montar en cada cambio de página
let menuScroll = 0;

export function AdminSidebar() {
    const contentRef = useRef<HTMLDivElement>(null);

    // Al montar, vuelve a la posición donde estaba el menú (si no, arranca siempre desde arriba)
    useLayoutEffect(() => {
        if (contentRef.current) contentRef.current.scrollTop = menuScroll;
    }, []);

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            size="lg"
                            asChild
                            className="group-data-[collapsible=icon]:overflow-visible group-data-[collapsible=icon]:p-0! hover:bg-transparent"
                        >
                            <Link href="/dashboard" prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent ref={contentRef} onScroll={(e) => (menuScroll = e.currentTarget.scrollTop)}>
                <NavMain label="Plataforma" items={mainNavItems} />
                <NavMain label="Ventas" items={salesNavItems} />
                <NavMain label="Inventario" items={stockNavItems} />
                <NavMain label="Catálogos" items={catalogNavItems} />
                <NavMain label="Administración" items={adminNavItems} />
            </SidebarContent>

            <SidebarFooter>
                <NavMain items={footerNavItems} className="mt-auto" />
                {/* Botón del usuario (abre Ajustes / Cerrar sesión) */}
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
