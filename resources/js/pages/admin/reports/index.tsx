/*
 * PÁGINA: Reportes  (ruta /admin/reports?from=&to=&branch=)
 * Ventas, ganancia (venta − costo de lo vendido), productos y tallas que más salen, formas de pago, vendedores,
 * sucursales, inventario valorizado, bajas y compras por proveedor.
 * Datos: app/Http/Controllers/Admin/ReportController.php
 */
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { RankedBars } from '@/components/admin/dashboard/ranked-bars';
import { unitsText } from '@/components/admin/products/variant-parts';
import { DailySalesChart } from '@/components/admin/reports/daily-sales-chart';
import { Input } from '@/components/ui/input';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay, money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type Option } from '@/types/admin/store';
import { Head, Link } from '@inertiajs/react';
import { BadgePercent, Boxes, CalendarDays, ChartColumn, CreditCard, PackageOpen, Receipt, Ruler, Shirt, TrendingUp } from 'lucide-react';

type Total = { name: string; count: number; total: number };

interface Props {
    filters: { from: string; to: string; branch: number | null };
    branches: Option[];
    paymentMethods: Record<string, string>;
    summary: {
        sales_count: number;
        units: number;
        revenue: number;
        cost: number;
        profit: number;
        average_ticket: number;
        cancelled: number;
        /** Descuentos generales dados en el punto de venta */
        discount: number;
        /** Lo dado de baja (dañado / perdido), al costo */
        write_offs: number;
    };
    byDay: { day: string; count: number; total: number }[];
    byMethod: { method: string; total: number }[];
    topProducts: { id: number; name: string; units: number; revenue: number; profit: number }[];
    bySize: { name: string; units: number }[];
    bySeller: Total[];
    byBranch: Total[];
    inventory: { name: string; units: number; value: number }[];
    purchases: Total[];
}

export default function Reports({
    filters,
    branches,
    paymentMethods,
    summary,
    byDay,
    byMethod,
    topProducts,
    bySize,
    bySeller,
    byBranch,
    inventory,
    purchases,
}: Props) {
    const applyFilters = useFilters('admin.reports.index', {
        from: filters.from,
        to: filters.to,
        branch: filters.branch ? String(filters.branch) : '',
    });
    const margin = summary.revenue > 0 ? Math.round((summary.profit / summary.revenue) * 100) : 0;
    const methodTotal = byMethod.reduce((sum, method) => sum + method.total, 0);

    return (
        <AdminLayout breadcrumbs={[{ title: 'Reportes', href: route('admin.reports.index') }]}>
            <Head title="Reportes" />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader
                    icon={ChartColumn}
                    title="Reportes"
                    description={`Del ${formatDay(filters.from)} al ${formatDay(filters.to)}. Solo cuentan las ventas completadas.`}
                    actions={
                        <>
                            <Input
                                type="date"
                                className="h-control w-40"
                                value={filters.from}
                                max={filters.to}
                                onChange={(e) => applyFilters({ from: e.target.value })}
                                aria-label="Desde"
                            />
                            <Input
                                type="date"
                                className="h-control w-40"
                                value={filters.to}
                                min={filters.from}
                                onChange={(e) => applyFilters({ to: e.target.value })}
                                aria-label="Hasta"
                            />
                            {branches.length > 1 && (
                                <SimpleSelect
                                    className="w-48"
                                    options={branches}
                                    value={filters.branch}
                                    allLabel="Todas las sucursales"
                                    onChange={(branch) => applyFilters({ branch })}
                                />
                            )}
                        </>
                    }
                />

                <StatGrid>
                    <StatCard
                        icon={Receipt}
                        label="Ventas"
                        value={money(summary.revenue)}
                        hint={`${summary.sales_count} ventas · ticket promedio ${money(summary.average_ticket)}`}
                    />
                    <StatCard
                        icon={PackageOpen}
                        tone="slate"
                        label="Costo de lo vendido"
                        value={money(summary.cost)}
                        hint={unitsText(summary.units)}
                    />
                    <StatCard
                        icon={TrendingUp}
                        tone={summary.profit < 0 ? 'red' : 'green'}
                        colorValue
                        label="Ganancia bruta"
                        value={money(summary.profit)}
                        hint={`Margen ${margin}%`}
                    />
                    <StatCard
                        icon={BadgePercent}
                        tone="amber"
                        label="Descuentos"
                        value={money(summary.discount)}
                        hint={`Bajas ${money(summary.write_offs)} · ${summary.cancelled} ventas anuladas`}
                    />
                </StatGrid>

                <Panel>
                    <PanelHeader
                        icon={CalendarDays}
                        title="Ventas por día"
                        description="Todos los días del período. Pasa el mouse por una barra para ver el detalle."
                    />
                    <DailySalesChart data={byDay} from={filters.from} to={filters.to} />
                </Panel>

                <div className="grid items-start gap-6 xl:grid-cols-3">
                    <Panel className="overflow-hidden xl:col-span-2">
                        <PanelHeader icon={Shirt} title="Productos más vendidos" />
                        <DataTable
                            head={
                                <>
                                    <Th>Producto</Th>
                                    <Th align="right">Unidades</Th>
                                    <Th align="right">Venta</Th>
                                    <Th align="right">Ganancia</Th>
                                </>
                            }
                        >
                            {topProducts.map((product) => (
                                <tr key={product.id}>
                                    <Td>
                                        <Link href={route('admin.products.show', product.id)} className="font-medium hover:underline">
                                            {product.name}
                                        </Link>
                                    </Td>
                                    <Td align="right">{product.units.toLocaleString('es')}</Td>
                                    <Td align="right">{money(product.revenue)}</Td>
                                    <Td align="right" className={cn(product.profit < 0 ? 'text-red-600' : 'text-emerald-600')}>
                                        {money(product.profit)}
                                    </Td>
                                </tr>
                            ))}
                            {topProducts.length === 0 && <EmptyRow colSpan={4} text="Sin ventas en el período." />}
                        </DataTable>
                    </Panel>

                    <div className="grid gap-6">
                        <Panel>
                            <PanelHeader icon={CreditCard} title="Formas de pago" />
                            <div className="p-5">
                                <RankedBars
                                    empty="Sin cobros en el período."
                                    rows={byMethod.map((method) => ({
                                        key: method.method,
                                        label: paymentMethods[method.method] ?? method.method,
                                        value: method.total,
                                        display: money(method.total),
                                        detail: `${methodTotal ? Math.round((method.total / methodTotal) * 100) : 0}% de lo cobrado`,
                                    }))}
                                />
                            </div>
                        </Panel>
                        <Panel>
                            <PanelHeader icon={Ruler} title="Tallas que más salen" description="Para saber qué reponer" />
                            <div className="p-5">
                                <RankedBars
                                    empty="Sin tallas vendidas en el período."
                                    rows={bySize.map((size) => ({
                                        key: size.name,
                                        label: size.name,
                                        value: size.units,
                                        display: unitsText(size.units),
                                    }))}
                                />
                            </div>
                        </Panel>
                    </div>
                </div>

                <div className="grid items-start gap-6 lg:grid-cols-2">
                    <TotalsTable title="Por vendedor" rows={bySeller} countLabel="Ventas" />
                    <TotalsTable title="Por sucursal" rows={byBranch} countLabel="Ventas" />
                    <TotalsTable title="Compras por proveedor" rows={purchases} countLabel="Compras" />
                    <Panel className="overflow-hidden">
                        <PanelHeader icon={Boxes} title="Inventario valorizado" description="Stock de hoy, al costo promedio." />
                        <DataTable
                            head={
                                <>
                                    <Th>Sucursal</Th>
                                    <Th align="right">Unidades</Th>
                                    <Th align="right">Valor</Th>
                                </>
                            }
                        >
                            {inventory.map((row) => (
                                <tr key={row.name}>
                                    <Td>{row.name}</Td>
                                    <Td align="right">{row.units.toLocaleString('es')}</Td>
                                    <Td align="right" className="font-medium">
                                        {money(row.value)}
                                    </Td>
                                </tr>
                            ))}
                            {inventory.length === 0 && <EmptyRow colSpan={3} />}
                        </DataTable>
                    </Panel>
                </div>
            </div>
        </AdminLayout>
    );
}

function TotalsTable({ title, rows, countLabel }: { title: string; rows: Total[]; countLabel: string }) {
    return (
        <Panel className="overflow-hidden">
            <PanelHeader title={title} />
            <DataTable
                head={
                    <>
                        <Th>Nombre</Th>
                        <Th align="right">{countLabel}</Th>
                        <Th align="right">Total</Th>
                    </>
                }
            >
                {rows.map((row) => (
                    <tr key={row.name}>
                        <Td>{row.name}</Td>
                        <Td align="right">{row.count}</Td>
                        <Td align="right" className="font-medium">
                            {money(row.total)}
                        </Td>
                    </tr>
                ))}
                {rows.length === 0 && <EmptyRow colSpan={3} text="Sin datos en el período." />}
            </DataTable>
        </Panel>
    );
}
