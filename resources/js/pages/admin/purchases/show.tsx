/*
 * PÁGINA: Detalle de compra  (ruta /admin/purchases/{id})
 * Datos: PurchaseController@show. Anular descuenta el stock que entró (solo si todavía está): PurchaseService::cancel.
 */
import { ReasonDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, Detail, Td, Th } from '@/components/admin/common/data-table';
import { DocStatus } from '@/components/admin/common/doc-status';
import { PageHeader } from '@/components/admin/common/page-header';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { ProductPhoto, unitsText, VariantTag } from '@/components/admin/products/variant-parts';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDate, formatDay, money } from '@/lib/format';
import { type Purchase } from '@/types/admin/store';
import { Head } from '@inertiajs/react';
import { Ban, ShoppingBag } from 'lucide-react';
import { useState } from 'react';

export default function PurchaseShow({ purchase }: { purchase: Purchase }) {
    const can = useCan();
    const [cancelling, setCancelling] = useState(false);
    const items = purchase.items ?? [];

    return (
        <AdminLayout
            breadcrumbs={[
                { title: 'Compras', href: route('admin.purchases.index') },
                { title: purchase.number, href: '#' },
            ]}
        >
            <Head title={`Compra ${purchase.number}`} />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader
                    icon={ShoppingBag}
                    title={`Compra ${purchase.number}`}
                    description={<DocStatus status={purchase.status} />}
                    actions={
                        can('compras.anular') &&
                        purchase.status === 'registrada' && (
                            <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700" onClick={() => setCancelling(true)}>
                                <Ban /> Anular
                            </Button>
                        )
                    }
                />

                {purchase.status === 'anulada' && (
                    <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm">
                        <Ban className="mt-0.5 size-4 shrink-0 text-red-600" />
                        <p>
                            Anulada por {purchase.cancelled_by?.name ?? '—'}
                            {purchase.cancelled_at && ` el ${formatDate(purchase.cancelled_at, { dateStyle: 'medium', timeStyle: 'short' })}`}.
                            Motivo: <strong>{purchase.cancel_reason}</strong>. El stock se descontó.
                        </p>
                    </div>
                )}

                <Panel className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5">
                    <Detail label="Proveedor">
                        {purchase.supplier?.name ?? '—'}
                        {purchase.supplier?.nit && <span className="text-muted-foreground block text-xs">NIT {purchase.supplier.nit}</span>}
                    </Detail>
                    <Detail label="Sucursal">{purchase.branch.name}</Detail>
                    <Detail label="Fecha">{formatDay(purchase.purchased_at)}</Detail>
                    <Detail label="Factura">{purchase.invoice_number ?? '—'}</Detail>
                    <Detail label="Registró">{purchase.registered_by?.name ?? '—'}</Detail>
                    {purchase.note && (
                        <div className="sm:col-span-2 lg:col-span-5">
                            <Detail label="Observación">{purchase.note}</Detail>
                        </div>
                    )}
                </Panel>

                <Panel className="overflow-hidden">
                    <PanelHeader
                        icon={ShoppingBag}
                        title="Productos comprados"
                        description={unitsText(items.reduce((sum, item) => sum + item.quantity, 0))}
                        aside={<span className="num font-display text-xl font-bold">{money(purchase.total)}</span>}
                    />
                    <DataTable
                        head={
                            <>
                                <Th>Producto</Th>
                                <Th>Talla y color</Th>
                                <Th>SKU</Th>
                                <Th align="right">Cantidad</Th>
                                <Th align="right">Costo</Th>
                                <Th align="right">Subtotal</Th>
                            </>
                        }
                    >
                        {items.map(({ id, variant, quantity, unit_cost, subtotal }) => (
                            <tr key={id}>
                                <Td>
                                    <div className="flex items-center gap-3">
                                        <ProductPhoto
                                            path={variant.product.image}
                                            name={variant.product.name}
                                            type={variant.product.type}
                                            className="size-9"
                                        />
                                        <span className="font-medium">{variant.product.name}</span>
                                    </div>
                                </Td>
                                <Td>
                                    <VariantTag size={variant.size?.name} color={variant.color?.name} hex={variant.color?.hex} />
                                </Td>
                                <Td className="num text-muted-foreground">{variant.sku}</Td>
                                <Td align="right">{quantity.toLocaleString('es')}</Td>
                                <Td align="right">{money(unit_cost)}</Td>
                                <Td align="right" className="font-medium">
                                    {money(subtotal)}
                                </Td>
                            </tr>
                        ))}
                    </DataTable>
                </Panel>
            </div>

            <ReasonDialog
                open={cancelling}
                onClose={() => setCancelling(false)}
                title={`Anular compra ${purchase.number}`}
                url={route('admin.purchases.cancel', purchase.id)}
            />
        </AdminLayout>
    );
}
