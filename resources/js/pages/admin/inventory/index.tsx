/*
 * PÁGINA: Inventario  (ruta /admin/inventory?branch=)
 * Datos: app/Http/Controllers/Admin/InventoryController.php -> index()
 *
 * Una fila por talla y color con lo que hay en la sucursal elegida. Desde cada fila: ver sus movimientos (kardex),
 * ajustar el stock o traspasar a otra sucursal (permiso inventario.ajustar).
 */
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { ActionButton, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { AdjustDialog, TransferDialog } from '@/components/admin/inventory/stock-dialogs';
import { StockLevel } from '@/components/admin/inventory/stock-level';
import { ProductPhoto, VariantTag } from '@/components/admin/products/variant-parts';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { money } from '@/lib/format';
import { type Paginated } from '@/types';
import { type InventoryVariant, type ListFilters, type Option } from '@/types/admin/store';
import { Head, Link, router } from '@inertiajs/react';
import { AlertTriangle, ArrowLeftRight, Boxes, Coins, History, PackageX, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';

interface Props {
    variants: Paginated<InventoryVariant>;
    filters: ListFilters;
    branches: Option[];
    /** Sucursales que pueden recibir un traspaso */
    destinations: Option[];
    /** Tipos que se registran a mano */
    movementTypes: Record<string, string>;
    totals: { units: number; value: number; low: number; out: number };
}

const LEVELS = [
    { id: 'available', name: 'Con stock' },
    { id: 'low', name: 'Stock bajo' },
    { id: 'out', name: 'Agotados' },
];

export default function InventoryIndex({ variants, filters, branches, destinations, movementTypes, totals }: Props) {
    const can = useCan();
    const applyFilters = useFilters('admin.inventory.index', filters);
    const [adjusting, setAdjusting] = useState<InventoryVariant | null>(null);
    const [transferring, setTransferring] = useState<InventoryVariant | null>(null);
    const branch = branches.find((option) => String(option.id) === String(filters.branch)) ?? branches[0];
    const canTransfer = can('inventario.ajustar') && destinations.some((option) => option.id !== branch?.id);

    return (
        <AdminLayout breadcrumbs={[{ title: 'Inventario', href: route('admin.inventory.index') }]}>
            <Head title="Inventario" />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader
                    icon={Boxes}
                    title="Inventario"
                    description={branch ? `Stock por talla y color en ${branch.name}.` : 'Todavía no hay sucursales.'}
                    actions={
                        <>
                            {branches.length > 1 && (
                                <SimpleSelect
                                    className="w-52"
                                    options={branches}
                                    value={filters.branch}
                                    onChange={(value) => applyFilters({ branch: value })}
                                />
                            )}
                            {can('compras.crear') && (
                                <Button asChild size="sm" className="btn-brand">
                                    <Link href={route('admin.purchases.create')}>
                                        <ShoppingBag /> Registrar compra
                                    </Link>
                                </Button>
                            )}
                        </>
                    }
                />

                <StatGrid>
                    <StatCard
                        icon={Boxes}
                        label="Unidades"
                        value={totals.units.toLocaleString('es')}
                        hint="En esta sucursal"
                        onClick={() => applyFilters({ level: 'available' })}
                    />
                    <StatCard icon={Coins} tone="green" label="Valor al costo" value={money(totals.value)} hint="Costo promedio de compra" />
                    <StatCard
                        icon={AlertTriangle}
                        tone={totals.low > 0 ? 'amber' : 'slate'}
                        colorValue={totals.low > 0}
                        label="Stock bajo"
                        value={totals.low}
                        hint="Tallas en o bajo su mínimo"
                        onClick={() => applyFilters({ level: 'low' })}
                    />
                    <StatCard
                        icon={PackageX}
                        tone={totals.out > 0 ? 'red' : 'slate'}
                        colorValue={totals.out > 0}
                        label="Agotados"
                        value={totals.out}
                        hint="Tallas que se terminaron"
                        onClick={() => applyFilters({ level: 'out' })}
                    />
                </StatGrid>

                <div className="surface overflow-hidden rounded-xl">
                    <TableToolbar
                        perPage={Number(filters.per_page ?? 15)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder="Producto, talla, color o código…"
                    >
                        <SimpleSelect
                            className="w-40"
                            options={LEVELS}
                            value={filters.level}
                            allLabel="Todo el stock"
                            onChange={(level) => applyFilters({ level })}
                        />
                    </TableToolbar>
                    <DataTable
                        head={
                            <>
                                <Th>Producto</Th>
                                <Th>Talla y color</Th>
                                <Th>SKU</Th>
                                <Th align="right">Stock</Th>
                                <Th>Nivel</Th>
                                <Th align="right">Costo prom.</Th>
                                <Th align="right">Precio</Th>
                                <Th align="right">Valor</Th>
                                <Th align="right">Acciones</Th>
                            </>
                        }
                    >
                        {variants.data.map((variant) => {
                            const stock = Number(variant.stock ?? 0);
                            const cost = Number(variant.unit_cost ?? 0);
                            return (
                                <tr key={variant.id}>
                                    <Td>
                                        <div className="flex items-center gap-3">
                                            <ProductPhoto
                                                path={variant.product.image}
                                                name={variant.product.name}
                                                type={variant.product.type}
                                                className="size-10"
                                            />
                                            <div className="min-w-0">
                                                <p className="font-semibold">{variant.product.name}</p>
                                                <p className="text-muted-foreground text-xs">
                                                    {[variant.product.category?.name, variant.product.brand?.name].filter(Boolean).join(' · ')}
                                                </p>
                                            </div>
                                        </div>
                                    </Td>
                                    <Td>
                                        <VariantTag size={variant.size?.name} color={variant.color?.name} hex={variant.color?.hex} />
                                    </Td>
                                    <Td className="num text-muted-foreground">{variant.sku}</Td>
                                    <Td align="right" className="text-sm font-bold">
                                        {stock.toLocaleString('es')}
                                    </Td>
                                    <Td>
                                        <StockLevel stock={stock} minStock={variant.product.min_stock ?? 0} />
                                    </Td>
                                    <Td align="right">{cost > 0 ? money(cost) : '—'}</Td>
                                    <Td align="right">{money(variant.sale_price)}</Td>
                                    <Td align="right" className="font-medium">
                                        {money(stock * cost)}
                                    </Td>
                                    <Td align="right">
                                        <RowActions>
                                            <ActionButton
                                                icon={History}
                                                label="Ver movimientos"
                                                onClick={() =>
                                                    router.visit(route('admin.inventory.show', { variant: variant.id, branch: filters.branch }))
                                                }
                                            />
                                            {can('inventario.ajustar') && (
                                                <ActionButton icon={SlidersHorizontal} label="Ajustar stock" onClick={() => setAdjusting(variant)} />
                                            )}
                                            {canTransfer && (
                                                <ActionButton
                                                    icon={ArrowLeftRight}
                                                    label="Traspasar a otra sucursal"
                                                    onClick={() => setTransferring(variant)}
                                                    disabled={stock === 0}
                                                    disabledReason="No hay stock para traspasar"
                                                />
                                            )}
                                        </RowActions>
                                    </Td>
                                </tr>
                            );
                        })}
                        {variants.data.length === 0 && <EmptyRow colSpan={9} text="No hay productos con estos filtros." />}
                    </DataTable>
                    <Pagination paginator={variants} itemName="tallas" />
                </div>
            </div>

            {adjusting && branch && (
                <AdjustDialog
                    variant={adjusting}
                    stock={Number(adjusting.stock ?? 0)}
                    unitCost={Number(adjusting.unit_cost ?? 0)}
                    branch={branch}
                    movementTypes={movementTypes}
                    onClose={() => setAdjusting(null)}
                />
            )}
            {transferring && branch && (
                <TransferDialog
                    variant={transferring}
                    stock={Number(transferring.stock ?? 0)}
                    branch={branch}
                    destinations={destinations}
                    onClose={() => setTransferring(null)}
                />
            )}
        </AdminLayout>
    );
}
