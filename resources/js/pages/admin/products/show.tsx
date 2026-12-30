/*
 * PÁGINA: Ficha del producto  (ruta /admin/products/{id})
 * Datos: ProductController@show. Cuadro de tallas por sucursal, y la lista de códigos y precios.
 */
import { DataTable, Detail, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { SegmentedControl } from '@/components/admin/common/segmented-control';
import { StatusBadge } from '@/components/admin/common/user-badges';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { VariantMatrix, type VariantRow } from '@/components/admin/products/variant-matrix';
import { ProductPhoto, VariantTag } from '@/components/admin/products/variant-parts';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDate, money } from '@/lib/format';
import { type Option } from '@/types/admin/store';
import { Head, Link } from '@inertiajs/react';
import { Barcode, Pencil, Ruler, Shirt } from 'lucide-react';
import { useState } from 'react';

interface Props {
    product: {
        id: number;
        name: string;
        type: string;
        type_label: string;
        team: string | null;
        sport: string | null;
        gender: string | null;
        description: string | null;
        image: string | null;
        min_stock: number;
        is_active: boolean;
        created_at: string;
        category: string | null;
        brand: string | null;
        registered_by: string | null;
        variants: VariantRow[];
    };
    branches: Option[];
}

export default function ProductShow({ product, branches }: Props) {
    const can = useCan();
    // 0 = todas las sucursales
    const [branch, setBranch] = useState(0);
    const stockOf = (variant: VariantRow) => (branch === 0 ? variant.stock : (variant.stocks[branch] ?? 0));
    const total = product.variants.reduce((sum, variant) => sum + stockOf(variant), 0);

    return (
        <AdminLayout
            breadcrumbs={[
                { title: 'Productos', href: route('admin.products.index') },
                { title: product.name, href: '#' },
            ]}
        >
            <Head title={product.name} />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader
                    icon={Shirt}
                    title={product.name}
                    description={<StatusBadge active={product.is_active} />}
                    actions={
                        can('productos.editar') && (
                            <Button asChild size="sm" className="btn-brand">
                                <Link href={route('admin.products.edit', product.id)}>
                                    <Pencil /> Editar
                                </Link>
                            </Button>
                        )
                    }
                />

                <Panel className="flex flex-col gap-6 p-5 sm:flex-row">
                    <ProductPhoto path={product.image} name={product.name} type={product.type} className="size-40 rounded-xl" />
                    <div className="grid flex-1 content-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Detail label="Tipo">{product.type_label}</Detail>
                        <Detail label="Categoría">{product.category ?? '—'}</Detail>
                        <Detail label="Marca">{product.brand ?? '—'}</Detail>
                        <Detail label="Equipo">{product.team ?? '—'}</Detail>
                        <Detail label="Deporte">{product.sport ?? '—'}</Detail>
                        <Detail label="Para">{product.gender ?? '—'}</Detail>
                        <Detail label="Stock mínimo por talla">{product.min_stock}</Detail>
                        <Detail label="Registrado">
                            {formatDate(product.created_at, { dateStyle: 'medium' })}
                            {product.registered_by && <span className="text-muted-foreground font-normal"> · {product.registered_by}</span>}
                        </Detail>
                        {product.description && (
                            <div className="sm:col-span-2 lg:col-span-4">
                                <Detail label="Descripción">
                                    <span className="font-normal whitespace-pre-line">{product.description}</span>
                                </Detail>
                            </div>
                        )}
                    </div>
                </Panel>

                <Panel>
                    <PanelHeader
                        icon={Ruler}
                        title="Stock por talla y color"
                        description={`${total.toLocaleString('es')} unidades. Rojo: sin stock. Ámbar: en o bajo el mínimo.`}
                        aside={
                            branches.length > 1 && (
                                <SegmentedControl
                                    label="Sucursal"
                                    options={[{ value: 0, label: 'Todas' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
                                    value={branch}
                                    onChange={setBranch}
                                />
                            )
                        }
                    />
                    <div className="p-5">
                        <VariantMatrix
                            variants={product.variants}
                            minStock={product.min_stock}
                            stockOf={stockOf}
                            href={
                                can('inventario.ver')
                                    ? (variant) => route('admin.inventory.show', { variant: variant.id, ...(branch && { branch }) })
                                    : undefined
                            }
                        />
                    </div>
                </Panel>

                <Panel className="overflow-hidden">
                    <PanelHeader icon={Barcode} title="Códigos y precios" />
                    <DataTable
                        head={
                            <>
                                <Th>Talla y color</Th>
                                <Th>SKU</Th>
                                <Th>Código de barras</Th>
                                <Th align="right">Precio</Th>
                                <Th align="right">Stock</Th>
                                <Th>Estado</Th>
                            </>
                        }
                    >
                        {product.variants.map((variant) => (
                            <tr key={variant.id}>
                                <Td>
                                    <VariantTag size={variant.size} color={variant.color} hex={variant.hex} />
                                </Td>
                                <Td className="num">{variant.sku}</Td>
                                <Td className="num text-muted-foreground">{variant.barcode ?? '—'}</Td>
                                <Td align="right" className="font-medium">
                                    {money(variant.price)}
                                </Td>
                                <Td align="right">{stockOf(variant).toLocaleString('es')}</Td>
                                <Td>
                                    <StatusBadge active={variant.is_active} />
                                </Td>
                            </tr>
                        ))}
                        {product.variants.length === 0 && <EmptyRow colSpan={6} />}
                    </DataTable>
                </Panel>
            </div>
        </AdminLayout>
    );
}
