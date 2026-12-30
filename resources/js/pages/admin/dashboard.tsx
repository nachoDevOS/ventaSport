import { PageHeader } from '@/components/admin/common/page-header';
import { SegmentedControl } from '@/components/admin/common/segmented-control';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { ALL } from '@/components/admin/common/table-toolbar';
import { DonutChart } from '@/components/admin/dashboard/donut-chart';
import { LiveBadge, LiveSales } from '@/components/admin/dashboard/live-sales';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { RankedBars } from '@/components/admin/dashboard/ranked-bars';
import { RecentUsers } from '@/components/admin/dashboard/recent-users';
import { RegistrationsChart } from '@/components/admin/dashboard/registrations-chart';
import { RolesDonut } from '@/components/admin/dashboard/roles-donut';
import { SalesHeatmap } from '@/components/admin/dashboard/sales-heatmap';
import { SalesTrendChart } from '@/components/admin/dashboard/sales-trend-chart';
import { KpiStrip } from '@/components/admin/dashboard/stat-card';
import { LowStockList } from '@/components/admin/dashboard/stock-alerts';
import { unitsText } from '@/components/admin/products/variant-parts';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { stagger } from '@/lib/effects';
import { greeting, money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { type DashboardInventory, type DashboardSales, type DashboardUsers } from '@/types/admin/dashboard';
import { type Option } from '@/types/admin/store';
import { Head, Link, router, usePage, usePoll } from '@inertiajs/react';
import { AlertTriangle, Boxes, ShoppingCart, Users } from 'lucide-react';
import { useState } from 'react';

/*
 * PÁGINA: Dashboard  (ruta /dashboard?days=30&branch=1)
 * Los datos (props) los arma app/Services/DashboardMetrics.php. Cada bloque llega en null si el usuario no tiene
 * su permiso: ventas (reportes.ver), stock (inventario.ver) y usuarios (usuarios.ver).
 * Esta página solo arma el diseño; cada bloque vive en components/admin/dashboard/.
 */

/** Cada cuánto se piden los datos en vivo. Con la pestaña oculta el navegador lo hace más lento. */
const LIVE_INTERVAL_MS = 30_000;

/** Color de cada forma de pago: siempre el mismo, aunque cambie el orden. */
const PAYMENT_COLORS: Record<string, string> = {
    efectivo: 'var(--series-1)',
    qr: 'var(--series-2)',
};
const CATEGORY_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)'];
const OTHER_COLOR = 'var(--muted-foreground)';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Dashboard',
        href: '/dashboard',
    },
];

interface DashboardProps {
    filters: { days: number; branch: number | null };
    periods: number[];
    branches: Option[];
    sales: DashboardSales | null;
    mySales: { count: number; total: number } | null;
    inventory: DashboardInventory | null;
    users: DashboardUsers | null;
}

function SalesSection({ sales, days }: { sales: DashboardSales; days: number }) {
    const { summary, daily, hours, topProducts, payments, categories, recentSales, branches } = sales;
    const salesWord = (count: number) => `${count} ${count === 1 ? 'venta' : 'ventas'}`;

    return (
        <>
            <div className="dash-rise">
                <KpiStrip
                    items={[
                        {
                            label: 'Ventas de hoy',
                            value: summary.today,
                            format: money,
                            hint: `${salesWord(summary.today_count)} · comparado con ayer a esta hora`,
                            trend: summary.today_trend,
                        },
                        {
                            label: `Ventas en ${days} días`,
                            value: summary.revenue,
                            format: money,
                            hint: `${salesWord(summary.count)} · ${summary.cancelled} anuladas`,
                            trend: summary.revenue_trend,
                            spark: daily.map((day) => day.total),
                        },
                        {
                            label: 'Ganancia bruta',
                            value: summary.profit,
                            format: money,
                            hint: summary.margin === null ? 'Venta menos costo' : `${summary.margin}% de margen`,
                        },
                        { label: 'Ticket promedio', value: summary.average_ticket, format: money, hint: 'Lo que deja cada venta' },
                    ]}
                />
            </div>

            <div className="dash-rise grid gap-6 lg:grid-cols-3" style={stagger(1)}>
                <Panel className="lg:col-span-2">
                    <PanelHeader title="Ventas y ganancia por día" description={`Últimos ${days} días, sin ventas anuladas`} />
                    <div className="p-5">
                        <SalesTrendChart data={daily} />
                    </div>
                </Panel>
                <Panel>
                    <PanelHeader title="Últimas ventas" description="Se actualiza sola" />
                    <LiveSales sales={recentSales} />
                </Panel>
            </div>

            <div className={cn('dash-rise grid gap-6 lg:grid-cols-2', branches.length > 0 && 'xl:grid-cols-3')} style={stagger(2)}>
                <Panel>
                    <PanelHeader title="Formas de pago" description="Cómo pagan los clientes" />
                    <div className="p-5">
                        <DonutChart
                            centerLabel="cobrado"
                            empty="Sin cobros en el período."
                            parts={payments.map((payment) => ({
                                key: payment.method,
                                label: payment.label,
                                value: payment.total,
                                color: PAYMENT_COLORS[payment.method] ?? OTHER_COLOR,
                            }))}
                        />
                    </div>
                </Panel>
                <Panel>
                    <PanelHeader title="Ventas por categoría" description="Qué mueve más a la tienda" />
                    <div className="p-5">
                        <DonutChart
                            centerLabel="vendido"
                            empty="Sin ventas en el período."
                            parts={categories.map((category, index) => ({
                                key: category.name,
                                label: category.name,
                                value: category.total,
                                color: CATEGORY_COLORS[index] ?? OTHER_COLOR,
                            }))}
                        />
                    </div>
                </Panel>
                {branches.length > 0 && (
                    <Panel className="lg:col-span-2 xl:col-span-1">
                        <PanelHeader title="Por sucursal" description="Cuánto vende cada una" />
                        <div className="p-5">
                            <RankedBars
                                empty="Sin ventas en el período."
                                rows={branches.map((branch) => ({
                                    key: branch.name,
                                    label: branch.name,
                                    value: branch.total,
                                    display: money(branch.total),
                                    detail: salesWord(branch.count),
                                }))}
                            />
                        </div>
                    </Panel>
                )}
            </div>

            <div className="dash-rise grid gap-6 lg:grid-cols-2" style={stagger(3)}>
                <Panel>
                    <PanelHeader title="Productos más vendidos" description="Por lo que dejaron en el período" />
                    <div className="p-5">
                        <RankedBars
                            empty="Sin productos vendidos en el período."
                            rows={topProducts.map((product) => ({
                                key: product.id,
                                label: product.name,
                                value: product.revenue,
                                display: money(product.revenue),
                                detail: unitsText(product.units),
                                href: route('admin.products.show', product.id),
                            }))}
                        />
                    </div>
                </Panel>
                <Panel>
                    <PanelHeader title="Horas de más movimiento" description="Ventas por día de la semana y hora" />
                    <div className="p-5">
                        <SalesHeatmap data={hours} />
                    </div>
                </Panel>
            </div>
        </>
    );
}

function InventorySection({ inventory, branch }: { inventory: DashboardInventory; branch: number | null }) {
    const { value, lowStock } = inventory;
    const openInventory = (level?: string) => router.get(route('admin.inventory.index'), { ...(level && { level }), ...(branch && { branch }) });

    return (
        <div className="dash-rise grid items-start gap-6 lg:grid-cols-3" style={stagger(4)}>
            <div className="grid gap-4">
                <StatCard icon={Boxes} label="Valor del inventario" value={money(value)} hint="Al costo de compra" onClick={() => openInventory()} />
                <StatCard
                    icon={AlertTriangle}
                    label="Tallas por reponer"
                    value={lowStock.count}
                    hint="En o bajo su stock mínimo"
                    tone={lowStock.count > 0 ? 'amber' : 'slate'}
                    colorValue={lowStock.count > 0}
                    onClick={() => openInventory('low')}
                />
            </div>
            <Panel className="lg:col-span-2">
                <PanelHeader title="Productos por reponer" description="Los más críticos primero" />
                <div className="p-5">
                    <LowStockList items={lowStock.items} count={lowStock.count} />
                </div>
            </Panel>
        </div>
    );
}

function UsersSection({ users }: { users: DashboardUsers }) {
    const { stats, monthly, roles, recentUsers } = users;
    // Totales y porcentajes calculados en el navegador a partir de los datos
    const yearTotal = monthly.reduce((s, m) => s + m.total, 0);
    const activeRate = stats.total ? Math.round((stats.active / stats.total) * 100) : 0;
    const verifiedRate = stats.total ? Math.round((stats.verified / stats.total) * 100) : 0;

    return (
        <>
            <KpiStrip
                items={[
                    { label: 'Usuarios totales', value: stats.total, hint: `${yearTotal} registrados en los últimos 12 meses` },
                    { label: 'Nuevos este mes', value: stats.newThisMonth, hint: 'Comparado con el mes anterior', trend: stats.growth },
                    { label: 'Cuentas activas', value: stats.active, hint: `${activeRate}% del total`, ratio: activeRate },
                    { label: 'Correo verificado', value: stats.verified, hint: `${verifiedRate}% del total`, ratio: verifiedRate },
                ]}
            />

            <div className="grid gap-6 lg:grid-cols-2">
                <Panel>
                    <PanelHeader
                        title="Registros de usuarios"
                        description="Cuentas nuevas por mes, últimos 12 meses"
                        aside={
                            <span className="num text-sm font-semibold">
                                {yearTotal} <span className="text-muted-foreground font-normal">en total</span>
                            </span>
                        }
                    />
                    <div className="p-5">
                        <RegistrationsChart data={monthly} />
                    </div>
                </Panel>
                <Panel>
                    <PanelHeader title="Distribución por rol" description="Cuentas según su nivel de permiso" />
                    <div className="p-5">
                        <RolesDonut roles={roles} />
                    </div>
                </Panel>
            </div>

            <RecentUsers users={recentUsers} />
        </>
    );
}

export default function Dashboard({ filters, periods, branches, sales, mySales, inventory, users }: DashboardProps) {
    const { auth } = usePage<SharedData>().props;
    const can = useCan();
    const applyFilters = useFilters('dashboard', filters);
    const today = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    const onlineToday = users?.stats.onlineToday;
    const hasLiveData = Boolean(sales || mySales || inventory);
    const [updatedAt, setUpdatedAt] = useState(() => new Date());

    // En vivo: pide solo lo que cambia, sin recargar la página. Las animaciones de carga no se repiten.
    usePoll(LIVE_INTERVAL_MS, { only: ['sales', 'mySales', 'inventory'], onSuccess: () => setUpdatedAt(new Date()) }, { autoStart: hasLiveData });

    return (
        <AdminLayout breadcrumbs={breadcrumbs}>
            <Head title="Dashboard" />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                {/* 1. Saludo + accesos rápidos */}
                <PageHeader
                    title={`${greeting()}, ${auth.user.name.split(' ')[0]}`}
                    description={
                        <>
                            <span className="inline-block first-letter:uppercase">{today}</span>
                            {onlineToday !== undefined &&
                                ` · ${onlineToday} ${onlineToday === 1 ? 'persona inició' : 'personas iniciaron'} sesión hoy`}
                        </>
                    }
                    actions={
                        <>
                            {can('ventas.crear') && (
                                <Button asChild size="sm" className="btn-brand">
                                    <Link href={route('admin.pos')}>
                                        <ShoppingCart /> Punto de venta
                                    </Link>
                                </Button>
                            )}
                            {can('usuarios.ver') && (
                                <Button asChild size="sm" variant="outline">
                                    <Link href={route('admin.users.index')}>
                                        <Users /> Gestionar usuarios
                                    </Link>
                                </Button>
                            )}
                        </>
                    }
                />

                {/* 2. Filtros: una sola fila arriba de todos los gráficos */}
                {hasLiveData && (
                    <div className="flex flex-wrap items-center gap-3">
                        {sales && (
                            <SegmentedControl
                                label="Período"
                                options={periods.map((days) => ({ value: days, label: `${days} días` }))}
                                value={filters.days}
                                onChange={(days) => applyFilters({ days })}
                            />
                        )}
                        {branches.length > 1 && (
                            <SimpleSelect
                                options={branches}
                                value={filters.branch}
                                onChange={(value) => applyFilters({ branch: value === ALL ? null : Number(value) })}
                                allLabel="Todas las sucursales"
                                className="w-56"
                            />
                        )}
                        <span className="sm:ml-auto">
                            <LiveBadge updatedAt={updatedAt} />
                        </span>
                    </div>
                )}

                {/* 3. Bloques según los permisos */}
                {sales && <SalesSection sales={sales} days={filters.days} />}
                {mySales && (
                    <StatGrid cols={2}>
                        <StatCard icon={ShoppingCart} label="Mis ventas de hoy" value={mySales.count} tone="blue" />
                        <StatCard icon={ShoppingCart} label="Vendido hoy" value={money(mySales.total)} tone="green" />
                    </StatGrid>
                )}
                {inventory && <InventorySection inventory={inventory} branch={filters.branch} />}
                {users && <UsersSection users={users} />}

                {!sales && !mySales && !inventory && !users && (
                    <Panel>
                        <p className="text-muted-foreground p-10 text-center text-sm">
                            Tu cuenta aún no tiene acceso a indicadores. Pídelo a un administrador.
                        </p>
                    </Panel>
                )}
            </div>
        </AdminLayout>
    );
}
