/*
 * PÁGINA: Movimientos de una talla (kardex)  (ruta /admin/inventory/{variante}?branch=)
 * Todo lo que entró y salió en la sucursal, lo más reciente primero, con el saldo que quedó en cada paso.
 */
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { StockLevel } from '@/components/admin/inventory/stock-level';
import { VariantTag, variantText } from '@/components/admin/products/variant-parts';
import { Pagination } from '@/components/shared/pagination';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDate, money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type Paginated } from '@/types';
import { type Option, type StockMovementRow, type Variant } from '@/types/admin/store';
import { Head, router } from '@inertiajs/react';
import { Boxes, Coins, History, Tag, Wallet } from 'lucide-react';

interface Props {
    variant: Variant;
    branches: Option[];
    branchId: number;
    stock: { quantity: number; unit_cost: number };
    movements: Paginated<StockMovementRow>;
}

export default function InventoryShow({ variant, branches, branchId, stock, movements }: Props) {
    const name = variantText(variant.size?.name, variant.color?.name);

    return (
        <AdminLayout
            breadcrumbs={[
                { title: 'Inventario', href: route('admin.inventory.index', { branch: branchId }) },
                { title: `${variant.product.name} · ${name}`, href: '#' },
            ]}
        >
            <Head title={`${variant.product.name} · ${name}`} />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader
                    icon={History}
                    title={variant.product.name}
                    description={
                        <span className="flex flex-wrap items-center gap-3">
                            <VariantTag size={variant.size?.name} color={variant.color?.name} hex={variant.color?.hex} />
                            <span className="num">{variant.sku}</span>
                            <StockLevel stock={stock.quantity} minStock={variant.product.min_stock ?? 0} />
                        </span>
                    }
                    actions={
                        branches.length > 1 && (
                            <SimpleSelect
                                className="w-52"
                                options={branches}
                                value={branchId}
                                onChange={(branch) => router.get(route('admin.inventory.show', { variant: variant.id, branch }))}
                            />
                        )
                    }
                />

                <StatGrid>
                    <StatCard
                        icon={Boxes}
                        label="Stock actual"
                        value={stock.quantity.toLocaleString('es')}
                        hint={`Mínimo ${variant.product.min_stock ?? 0}`}
                    />
                    <StatCard icon={Coins} tone="slate" label="Costo promedio" value={money(stock.unit_cost)} hint="Se recalcula en cada compra" />
                    <StatCard icon={Tag} tone="green" label="Precio de venta" value={money(variant.sale_price)} />
                    <StatCard icon={Wallet} tone="violet" label="Valor en stock" value={money(stock.quantity * stock.unit_cost)} hint="Al costo" />
                </StatGrid>

                <Panel className="overflow-hidden">
                    <PanelHeader icon={History} title="Movimientos" description="Compras, ventas, ajustes y traspasos de esta talla." />
                    <DataTable
                        head={
                            <>
                                <Th>Fecha</Th>
                                <Th>Movimiento</Th>
                                <Th>Documento / motivo</Th>
                                <Th>Usuario</Th>
                                <Th align="right">Cantidad</Th>
                                <Th align="right">Costo</Th>
                                <Th align="right">Saldo</Th>
                            </>
                        }
                    >
                        {movements.data.map((movement) => (
                            <tr key={movement.id}>
                                <Td className="num text-muted-foreground whitespace-nowrap">
                                    {formatDate(movement.created_at, { dateStyle: 'short', timeStyle: 'short' })}
                                </Td>
                                <Td className="font-medium">{movement.type_label}</Td>
                                <Td>
                                    {movement.document && <span className="num font-medium">{movement.document}</span>}
                                    {movement.note && <p className="text-muted-foreground text-xs">{movement.note}</p>}
                                    {!movement.document && !movement.note && '—'}
                                </Td>
                                <Td className="text-muted-foreground">{movement.user ?? '—'}</Td>
                                <Td align="right" className={cn('font-semibold', movement.quantity > 0 ? 'text-emerald-600' : 'text-red-600')}>
                                    {movement.quantity > 0 ? '+' : '−'}
                                    {Math.abs(movement.quantity).toLocaleString('es')}
                                </Td>
                                <Td align="right">{money(movement.unit_cost)}</Td>
                                <Td align="right" className="font-semibold">
                                    {movement.balance.toLocaleString('es')}
                                </Td>
                            </tr>
                        ))}
                        {movements.data.length === 0 && <EmptyRow colSpan={7} text="Sin movimientos en esta sucursal." />}
                    </DataTable>
                    <Pagination paginator={movements} itemName="movimientos" />
                </Panel>
            </div>
        </AdminLayout>
    );
}
