/*
 * PÁGINA: Compras  (ruta /admin/purchases)
 * Datos: app/Http/Controllers/Admin/PurchaseController.php -> index()
 * Una compra suma stock y recalcula el costo promedio. No se elimina: se anula (si lo comprado sigue en stock).
 */
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { DocStatus, statusOptions } from '@/components/admin/common/doc-status';
import { PageHeader } from '@/components/admin/common/page-header';
import { ActionButton, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDay, money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type Paginated } from '@/types';
import { type ListFilters, type Option, type Purchase } from '@/types/admin/store';
import { Head, Link, router } from '@inertiajs/react';
import { Eye, Plus, Receipt, ShoppingBag } from 'lucide-react';

interface Props {
    purchases: Paginated<Purchase>;
    filters: ListFilters;
    branches: Option[];
    /** Compras registradas en el mes actual */
    month: { total: number; count: number };
}

export default function PurchasesIndex({ purchases, filters, branches, month }: Props) {
    const can = useCan();
    const applyFilters = useFilters('admin.purchases.index', filters);

    return (
        <AdminLayout breadcrumbs={[{ title: 'Compras', href: route('admin.purchases.index') }]}>
            <Head title="Compras" />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader
                    icon={ShoppingBag}
                    title="Compras"
                    description="Mercadería que entra. Al registrarla, el stock sube en el momento."
                    actions={
                        can('compras.crear') && (
                            <Button asChild size="sm" className="btn-brand">
                                <Link href={route('admin.purchases.create')}>
                                    <Plus /> Nueva compra
                                </Link>
                            </Button>
                        )
                    }
                />

                <StatGrid cols={2}>
                    <StatCard compact icon={ShoppingBag} label="Comprado este mes" value={money(month.total)} />
                    <StatCard compact icon={Receipt} tone="slate" label="Compras este mes" value={month.count} />
                </StatGrid>

                <div className="surface overflow-hidden rounded-xl">
                    <TableToolbar
                        perPage={Number(filters.per_page ?? 10)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder="N° de compra, factura o proveedor…"
                    >
                        {branches.length > 1 && (
                            <SimpleSelect
                                className="w-48"
                                options={branches}
                                value={filters.branch}
                                allLabel="Todas las sucursales"
                                onChange={(branch) => applyFilters({ branch })}
                            />
                        )}
                        <SimpleSelect
                            className="w-40"
                            options={statusOptions(['registrada', 'anulada'])}
                            value={filters.status}
                            allLabel="Todos los estados"
                            onChange={(status) => applyFilters({ status })}
                        />
                    </TableToolbar>
                    <DataTable
                        head={
                            <>
                                <Th>N°</Th>
                                <Th>Fecha</Th>
                                <Th>Proveedor</Th>
                                <Th>Sucursal</Th>
                                <Th align="right">Unidades</Th>
                                <Th align="right">Total</Th>
                                <Th>Estado</Th>
                                <Th align="right">Acciones</Th>
                            </>
                        }
                    >
                        {purchases.data.map((purchase) => (
                            <tr key={purchase.id} className={cn(purchase.status === 'anulada' && 'opacity-60')}>
                                <Td>
                                    <Link href={route('admin.purchases.show', purchase.id)} className="num font-medium hover:underline">
                                        {purchase.number}
                                    </Link>
                                    {purchase.invoice_number && <p className="text-muted-foreground text-xs">Factura {purchase.invoice_number}</p>}
                                </Td>
                                <Td className="num text-muted-foreground whitespace-nowrap">{formatDay(purchase.purchased_at)}</Td>
                                <Td>{purchase.supplier?.name ?? '—'}</Td>
                                <Td className="text-muted-foreground">{purchase.branch.name}</Td>
                                <Td align="right">{Number(purchase.units ?? 0).toLocaleString('es')}</Td>
                                <Td align="right" className="font-medium">
                                    {money(purchase.total)}
                                </Td>
                                <Td>
                                    <DocStatus status={purchase.status} />
                                </Td>
                                <Td align="right">
                                    <RowActions>
                                        <ActionButton
                                            icon={Eye}
                                            label="Ver compra"
                                            onClick={() => router.visit(route('admin.purchases.show', purchase.id))}
                                        />
                                    </RowActions>
                                </Td>
                            </tr>
                        ))}
                        {purchases.data.length === 0 && <EmptyRow colSpan={8} text="No hay compras con estos filtros." />}
                    </DataTable>
                    <Pagination paginator={purchases} itemName="compras" />
                </div>
            </div>
        </AdminLayout>
    );
}
