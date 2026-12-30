/*
 * PÁGINA: Productos  (ruta /admin/products)
 * Datos: app/Http/Controllers/Admin/ProductController.php -> index()
 *
 * Uniformes y accesorios. La flecha junto al nombre despliega las tallas y colores con su precio y su stock.
 */
import { ReasonDialog } from '@/components/admin/common/confirm-dialog';
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { ActionButton, RowActions } from '@/components/admin/common/row-actions';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { TableToolbar } from '@/components/admin/common/table-toolbar';
import { StatusBadge } from '@/components/admin/common/user-badges';
import { VariantMatrix, type VariantRow } from '@/components/admin/products/variant-matrix';
import { ColorDot, ProductPhoto } from '@/components/admin/products/variant-parts';
import { Pagination } from '@/components/shared/pagination';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import { useFilters } from '@/hooks/use-filters';
import AdminLayout from '@/layouts/admin/admin-layout';
import { money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type Paginated } from '@/types';
import { type ListFilters, type Option } from '@/types/admin/store';
import { Head, Link, router } from '@inertiajs/react';
import { ChevronRight, Eye, Layers, Package, Pencil, Plus, Shirt, Trash2, Volleyball } from 'lucide-react';
import { Fragment, useState } from 'react';

interface ProductRow {
    id: number;
    name: string;
    type: string;
    team: string | null;
    sport: string | null;
    image: string | null;
    image_thumb: string | null;
    min_stock: number;
    is_active: boolean;
    category: string | null;
    brand: string | null;
    variants: VariantRow[];
}

interface Props {
    products: Paginated<ProductRow>;
    filters: ListFilters;
    types: Record<string, string>;
    categories: Option[];
    brands: Option[];
    stats: { total: number; uniforms: number; accessories: number; variants: number };
}

/** "Bs 80,00" o "Bs 80,00 – 95,00" si cambia según la talla. */
function priceText(variants: VariantRow[]): string {
    if (variants.length === 0) return '—';
    const prices = variants.map((variant) => variant.price);
    const [min, max] = [Math.min(...prices), Math.max(...prices)];
    return min === max ? money(min) : `${money(min)} – ${money(max, false)}`;
}

export default function ProductsIndex({ products, filters, types, categories, brands, stats }: Props) {
    const can = useCan();
    const applyFilters = useFilters('admin.products.index', filters);
    const [expanded, setExpanded] = useState<number | null>(null);
    const [deleting, setDeleting] = useState<ProductRow | null>(null);
    const columns = 8;

    return (
        <AdminLayout breadcrumbs={[{ title: 'Productos', href: route('admin.products.index') }]}>
            <Head title="Productos" />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader
                    icon={Shirt}
                    title="Productos"
                    description="Uniformes y accesorios deportivos, con sus tallas, colores y precios."
                    actions={
                        can('productos.crear') && (
                            <Button asChild size="sm" className="btn-brand">
                                <Link href={route('admin.products.create')}>
                                    <Plus /> Nuevo producto
                                </Link>
                            </Button>
                        )
                    }
                />

                <StatGrid>
                    <StatCard compact icon={Package} label="Productos" value={stats.total} onClick={() => applyFilters({ type: '' })} />
                    <StatCard compact icon={Shirt} label="Uniformes" value={stats.uniforms} onClick={() => applyFilters({ type: 'uniforme' })} />
                    <StatCard
                        compact
                        icon={Volleyball}
                        tone="amber"
                        label="Accesorios"
                        value={stats.accessories}
                        onClick={() => applyFilters({ type: 'accesorio' })}
                    />
                    <StatCard compact icon={Layers} tone="violet" label="Tallas y colores" value={stats.variants} />
                </StatGrid>

                <div className="surface overflow-hidden rounded-xl">
                    <TableToolbar
                        perPage={Number(filters.per_page ?? 10)}
                        onPerPageChange={(n) => applyFilters({ per_page: String(n) })}
                        search={filters.search ?? ''}
                        onSearch={(search) => applyFilters({ search })}
                        searchPlaceholder="Nombre, equipo, marca o código…"
                    >
                        <SimpleSelect
                            className="w-40"
                            options={Object.entries(types).map(([id, name]) => ({ id, name }))}
                            value={filters.type}
                            allLabel="Todos los tipos"
                            onChange={(type) => applyFilters({ type })}
                        />
                        <SimpleSelect
                            className="w-44"
                            options={categories}
                            value={filters.category}
                            allLabel="Todas las categorías"
                            onChange={(category) => applyFilters({ category })}
                        />
                        <SimpleSelect
                            className="w-40"
                            options={brands}
                            value={filters.brand}
                            allLabel="Todas las marcas"
                            onChange={(brand) => applyFilters({ brand })}
                        />
                        <SimpleSelect
                            className="w-36"
                            options={[
                                { id: 'active', name: 'Activos' },
                                { id: 'inactive', name: 'Inactivos' },
                            ]}
                            value={filters.status}
                            allLabel="Todos"
                            onChange={(status) => applyFilters({ status })}
                        />
                    </TableToolbar>
                    <DataTable
                        head={
                            <>
                                <Th>Producto</Th>
                                <Th>Categoría</Th>
                                <Th>Marca</Th>
                                <Th>Colores</Th>
                                <Th align="right">Precio</Th>
                                <Th align="right">Stock</Th>
                                <Th>Estado</Th>
                                <Th align="right">Acciones</Th>
                            </>
                        }
                    >
                        {products.data.map((product) => {
                            const isOpen = expanded === product.id;
                            const stock = product.variants.reduce((sum, variant) => sum + variant.stock, 0);
                            const colors = [...new Map(product.variants.filter((v) => v.color).map((v) => [v.color, v.hex])).entries()];
                            return (
                                <Fragment key={product.id}>
                                    <tr className={cn(!product.is_active && 'opacity-60', isOpen && 'bg-muted/40')}>
                                        <Td>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setExpanded(isOpen ? null : product.id)}
                                                    aria-expanded={isOpen}
                                                    aria-label={isOpen ? 'Ocultar tallas' : 'Ver tallas'}
                                                    className="hover:bg-muted rounded-md p-1"
                                                >
                                                    <ChevronRight
                                                        className={cn(
                                                            'text-muted-foreground size-4 transition-transform',
                                                            isOpen && 'text-primary rotate-90',
                                                        )}
                                                    />
                                                </button>
                                                <ProductPhoto
                                                    path={product.image_thumb ?? product.image}
                                                    name={product.name}
                                                    type={product.type}
                                                    className="size-10"
                                                />
                                                <div className="min-w-0">
                                                    <Link href={route('admin.products.show', product.id)} className="font-semibold hover:underline">
                                                        {product.name}
                                                    </Link>
                                                    <p className="text-muted-foreground text-xs">
                                                        {[types[product.type], product.team, product.sport].filter(Boolean).join(' · ')}
                                                    </p>
                                                </div>
                                            </div>
                                        </Td>
                                        <Td className="text-muted-foreground">{product.category ?? '—'}</Td>
                                        <Td className="text-muted-foreground">{product.brand ?? '—'}</Td>
                                        <Td>
                                            <span className="flex gap-1">
                                                {colors.map(([name, hex]) => (
                                                    <ColorDot key={name} hex={hex} name={name} className="size-4" />
                                                ))}
                                                {colors.length === 0 && <span className="text-muted-foreground">—</span>}
                                            </span>
                                        </Td>
                                        <Td align="right">{priceText(product.variants)}</Td>
                                        <Td align="right" className={cn('font-medium', stock === 0 && 'text-red-600')}>
                                            {stock.toLocaleString('es')}
                                        </Td>
                                        <Td>
                                            <StatusBadge active={product.is_active} />
                                        </Td>
                                        <Td align="right">
                                            <RowActions>
                                                <ActionButton
                                                    icon={Eye}
                                                    label="Ver producto"
                                                    onClick={() => router.visit(route('admin.products.show', product.id))}
                                                />
                                                {can('productos.editar') && (
                                                    <ActionButton
                                                        icon={Pencil}
                                                        label="Editar"
                                                        onClick={() => router.visit(route('admin.products.edit', product.id))}
                                                    />
                                                )}
                                                {can('productos.eliminar') && (
                                                    <ActionButton
                                                        icon={Trash2}
                                                        label="Eliminar"
                                                        tone="danger"
                                                        onClick={() => setDeleting(product)}
                                                        disabled={stock > 0}
                                                        disabledReason="Todavía tiene stock"
                                                    />
                                                )}
                                            </RowActions>
                                        </Td>
                                    </tr>
                                    {isOpen && (
                                        <tr className="bg-muted/40 hover:bg-muted/40!">
                                            <td colSpan={columns} className="px-4 pt-1 pb-4">
                                                <VariantMatrix variants={product.variants} minStock={product.min_stock} />
                                            </td>
                                        </tr>
                                    )}
                                </Fragment>
                            );
                        })}
                        {products.data.length === 0 && <EmptyRow colSpan={columns} text="No hay productos con estos filtros." />}
                    </DataTable>
                    <Pagination paginator={products} itemName="productos" />
                </div>
            </div>

            <ReasonDialog
                action="eliminar"
                open={deleting !== null}
                onClose={() => setDeleting(null)}
                title={`¿Eliminar ${deleting?.name ?? 'producto'}?`}
                url={deleting ? route('admin.products.destroy', deleting.id) : ''}
            />
        </AdminLayout>
    );
}
