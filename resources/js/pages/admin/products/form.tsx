/*
 * PÁGINA: Nuevo / editar producto  (rutas /admin/products/create y /admin/products/{id}/edit)
 *
 * 1. Datos del producto (tipo, categoría, marca, equipo, deporte, foto).
 * 2. Tallas y colores: se marcan las tallas y los colores que tiene y "Generar" arma todas las combinaciones con el mismo
 *    precio; después cada fila se puede cambiar (precio, código de barras) o quitar.
 *    Un accesorio sin talla ni color lleva una sola fila "Único".
 * El SKU se arma solo si se deja vacío (ej: P0012-M-ROJ). El stock NO se carga aquí: entra por Compras o Inventario.
 */
import { DataTable, EmptyRow, Td, Th } from '@/components/admin/common/data-table';
import { ImageUpload } from '@/components/admin/common/image-upload';
import { PageHeader } from '@/components/admin/common/page-header';
import { QuantityInput } from '@/components/admin/common/quantity-input';
import { ActionButton } from '@/components/admin/common/row-actions';
import { SegmentedControl } from '@/components/admin/common/segmented-control';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { ALL } from '@/components/admin/common/table-toolbar';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { ColorDot, VariantTag } from '@/components/admin/products/variant-parts';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import AdminLayout from '@/layouts/admin/admin-layout';
import { cn } from '@/lib/utils';
import { type ColorOption, type Option } from '@/types/admin/store';
import { Head, Link, useForm } from '@inertiajs/react';
import { ImageIcon, LoaderCircle, Ruler, Save, Shirt, Trash2, Wand2 } from 'lucide-react';
import { FormEventHandler, useState } from 'react';

type VariantForm = {
    id: number | null;
    size_id: number | null;
    color_id: number | null;
    sku: string | null;
    barcode: string | null;
    sale_price: string | number;
    is_active: boolean;
    /** Solo para mostrar: con stock no se puede quitar */
    stock?: number;
};

interface Props {
    product: {
        id: number;
        name: string;
        type: string;
        category_id: number | null;
        brand_id: number | null;
        sport: string | null;
        team: string | null;
        gender: string;
        description: string | null;
        image: string | null;
        min_stock: number;
        is_active: boolean;
        variants: VariantForm[];
    } | null;
    types: Record<string, string>;
    genders: Record<string, string>;
    categories: Option[];
    brands: Option[];
    sizes: Option[];
    colors: ColorOption[];
    /** Sugerencias de lo ya escrito en otros productos */
    sports: string[];
    teams: string[];
}

const toOptions = (map: Record<string, string>) => Object.entries(map).map(([id, name]) => ({ id, name }));
const keyOf = (sizeId: number | null, colorId: number | null) => `${sizeId ?? 0}-${colorId ?? 0}`;

export default function ProductFormPage({ product, types, genders, categories, brands, sizes, colors, sports, teams }: Props) {
    const { data, setData, post, processing, errors, transform } = useForm({
        name: product?.name ?? '',
        type: product?.type ?? 'uniforme',
        category_id: product?.category_id ? String(product.category_id) : '',
        brand_id: product?.brand_id ? String(product.brand_id) : '',
        sport: product?.sport ?? '',
        team: product?.team ?? '',
        gender: product?.gender ?? 'unisex',
        description: product?.description ?? '',
        min_stock: String(product?.min_stock ?? 3),
        is_active: product?.is_active ?? true,
        image: null as File | null,
        remove_image: false as boolean,
        variants: (product?.variants ?? []) as VariantForm[],
    });
    const err = errors as Record<string, string | undefined>;
    const title = product ? 'Editar producto' : 'Nuevo producto';

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        // Siempre POST con FormData: PHP no lee archivos en un PUT, por eso _method
        transform((d) => ({
            ...d,
            ...(product && { _method: 'put' }),
            is_active: d.is_active ? 1 : 0,
            remove_image: d.remove_image ? 1 : 0,
            variants: d.variants.map(({ id, size_id, color_id, sku, barcode, sale_price, is_active }) => ({
                id,
                size_id,
                color_id,
                sku,
                barcode,
                sale_price,
                is_active: is_active ? 1 : 0,
            })),
        }));
        post(product ? route('admin.products.update', product.id) : route('admin.products.store'), { forceFormData: true, preserveScroll: true });
    };

    const setVariant = (index: number, changes: Partial<VariantForm>) =>
        setData(
            'variants',
            data.variants.map((variant, i) => (i === index ? { ...variant, ...changes } : variant)),
        );

    /** Agrega las combinaciones que faltan, sin tocar las que ya están, y ordena por color y talla. */
    const addVariants = (sizeIds: number[], colorIds: number[], price: string) => {
        const present = new Set(data.variants.map((variant) => keyOf(variant.size_id, variant.color_id)));
        const added = (colorIds.length ? colorIds : [null]).flatMap((colorId) =>
            (sizeIds.length ? sizeIds : [null])
                .filter((sizeId) => !present.has(keyOf(sizeId, colorId)))
                .map((sizeId) => ({ id: null, size_id: sizeId, color_id: colorId, sku: '', barcode: '', sale_price: price, is_active: true })),
        );
        const position = (list: { id: number }[], id: number | null) => list.findIndex((item) => item.id === id);
        setData(
            'variants',
            [...data.variants, ...added].sort(
                (a, b) => position(colors, a.color_id) - position(colors, b.color_id) || position(sizes, a.size_id) - position(sizes, b.size_id),
            ),
        );
    };

    return (
        <AdminLayout
            breadcrumbs={[
                { title: 'Productos', href: route('admin.products.index') },
                { title: product?.name ?? title, href: '#' },
            ]}
        >
            <Head title={title} />
            <form onSubmit={submit} className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader icon={Shirt} title={title} description="Los datos del producto y las tallas y colores en que se vende." />

                <div className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
                    <Panel>
                        <PanelHeader icon={Shirt} title="Datos del producto" />
                        <div className="grid gap-4 p-5 sm:grid-cols-2">
                            <div className="grid gap-2 sm:col-span-2">
                                <Label>Tipo</Label>
                                <SegmentedControl
                                    label="Tipo de producto"
                                    className="justify-self-start"
                                    options={Object.entries(types).map(([value, label]) => ({ value, label }))}
                                    value={data.type}
                                    onChange={(type) => setData('type', type)}
                                />
                                <InputError message={errors.type} />
                            </div>
                            <Field label="Nombre" htmlFor="name" error={errors.name} className="sm:col-span-2">
                                <Input
                                    id="name"
                                    autoFocus={!product}
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    placeholder={data.type === 'accesorio' ? 'Balón de fútbol N° 5' : 'Camiseta titular 2026'}
                                />
                            </Field>
                            <Field label="Categoría" htmlFor="category_id" error={errors.category_id}>
                                <SimpleSelect
                                    id="category_id"
                                    options={categories}
                                    value={data.category_id}
                                    allLabel="Sin categoría"
                                    onChange={(value) => setData('category_id', value === ALL ? '' : value)}
                                />
                            </Field>
                            <Field label="Marca" htmlFor="brand_id" error={errors.brand_id}>
                                <SimpleSelect
                                    id="brand_id"
                                    options={brands}
                                    value={data.brand_id}
                                    allLabel="Sin marca"
                                    onChange={(value) => setData('brand_id', value === ALL ? '' : value)}
                                />
                            </Field>
                            <Field label="Deporte" htmlFor="sport" error={errors.sport}>
                                <Input
                                    id="sport"
                                    list="sports"
                                    value={data.sport}
                                    onChange={(e) => setData('sport', e.target.value)}
                                    placeholder="Fútbol, vóley…"
                                />
                                <Suggestions id="sports" options={sports} />
                            </Field>
                            <Field label="Equipo" htmlFor="team" error={errors.team}>
                                <Input
                                    id="team"
                                    list="teams"
                                    value={data.team}
                                    onChange={(e) => setData('team', e.target.value)}
                                    placeholder="Opcional"
                                />
                                <Suggestions id="teams" options={teams} />
                            </Field>
                            <Field label="Para" htmlFor="gender" error={errors.gender}>
                                <SimpleSelect
                                    id="gender"
                                    options={toOptions(genders)}
                                    value={data.gender}
                                    onChange={(value) => setData('gender', value)}
                                />
                            </Field>
                            <Field label="Stock mínimo por talla" htmlFor="min_stock" error={errors.min_stock}>
                                <QuantityInput id="min_stock" min={0} value={data.min_stock} onChange={(value) => setData('min_stock', value)} />
                            </Field>
                            <Field label="Descripción" htmlFor="description" error={errors.description} className="sm:col-span-2">
                                <textarea
                                    id="description"
                                    rows={3}
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    placeholder="Tela, corte, qué incluye…"
                                    className="border-input placeholder:text-muted-foreground focus-visible:ring-ring w-full rounded-md border bg-transparent px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                                />
                            </Field>
                            <label className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 sm:col-span-2">
                                <Checkbox checked={data.is_active} onCheckedChange={(checked) => setData('is_active', checked === true)} />
                                <span className="text-sm">A la venta (aparece en el punto de venta)</span>
                            </label>
                        </div>
                    </Panel>

                    <Panel>
                        <PanelHeader icon={ImageIcon} title="Foto" />
                        <div className="p-5">
                            <ImageUpload
                                stacked
                                current={product?.image}
                                file={data.image}
                                removed={data.remove_image}
                                error={errors.image}
                                onChange={(file) => setData((d) => ({ ...d, image: file, remove_image: false }))}
                                onRemove={() => setData((d) => ({ ...d, image: null, remove_image: true }))}
                            />
                        </div>
                    </Panel>
                </div>

                <Panel className="overflow-hidden">
                    <PanelHeader
                        icon={Ruler}
                        title="Tallas, colores y precio"
                        description="Marca las tallas y los colores que tiene y genera todas las combinaciones de una vez."
                    />
                    <VariantGenerator sizes={sizes} colors={colors} onGenerate={addVariants} />
                    <DataTable
                        stack={false}
                        head={
                            <>
                                <Th>Talla y color</Th>
                                <Th>Precio de venta (Bs)</Th>
                                <Th>Código de barras</Th>
                                <Th>SKU</Th>
                                <Th align="center">A la venta</Th>
                                <Th align="right">Quitar</Th>
                            </>
                        }
                    >
                        {data.variants.map((variant, index) => {
                            const size = sizes.find((option) => option.id === variant.size_id);
                            const color = colors.find((option) => option.id === variant.color_id);
                            const label = [size?.name, color?.name].filter(Boolean).join(' ') || 'Único';
                            const stock = variant.stock ?? 0;
                            return (
                                <tr key={variant.id ?? keyOf(variant.size_id, variant.color_id)}>
                                    <Td>
                                        <VariantTag size={size?.name} color={color?.name} hex={color?.hex} />
                                        <InputError message={err[`variants.${index}.size_id`]} />
                                    </Td>
                                    <Td>
                                        <Input
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            inputMode="decimal"
                                            aria-label={`Precio de ${label}`}
                                            className="num h-9 w-32"
                                            value={variant.sale_price}
                                            onChange={(e) => setVariant(index, { sale_price: e.target.value })}
                                        />
                                        <InputError message={err[`variants.${index}.sale_price`]} />
                                    </Td>
                                    <Td>
                                        <Input
                                            aria-label={`Código de barras de ${label}`}
                                            className="num h-9 w-44"
                                            value={variant.barcode ?? ''}
                                            placeholder="Opcional"
                                            // El lector "presiona" Enter al terminar: que no guarde el formulario
                                            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                                            onChange={(e) => setVariant(index, { barcode: e.target.value })}
                                        />
                                        <InputError message={err[`variants.${index}.barcode`]} />
                                    </Td>
                                    <Td>
                                        <Input
                                            aria-label={`SKU de ${label}`}
                                            className="num h-9 w-40"
                                            value={variant.sku ?? ''}
                                            placeholder="Automático"
                                            onChange={(e) => setVariant(index, { sku: e.target.value })}
                                        />
                                        <InputError message={err[`variants.${index}.sku`]} />
                                    </Td>
                                    <Td align="center">
                                        <Checkbox
                                            aria-label={`${label} a la venta`}
                                            checked={variant.is_active}
                                            onCheckedChange={(checked) => setVariant(index, { is_active: checked === true })}
                                        />
                                    </Td>
                                    <Td align="right">
                                        <ActionButton
                                            icon={Trash2}
                                            label="Quitar"
                                            tone="danger"
                                            disabled={stock > 0}
                                            disabledReason={`Tiene ${stock} en stock`}
                                            onClick={() =>
                                                setData(
                                                    'variants',
                                                    data.variants.filter((_, i) => i !== index),
                                                )
                                            }
                                        />
                                    </Td>
                                </tr>
                            );
                        })}
                        {data.variants.length === 0 && <EmptyRow colSpan={6} text="Todavía no hay tallas ni colores: genera al menos una fila." />}
                    </DataTable>
                    {errors.variants && (
                        <div className="border-t px-5 py-3">
                            <InputError message={errors.variants} />
                        </div>
                    )}
                </Panel>

                <div className="flex justify-end gap-2">
                    <Button asChild type="button" variant="outline">
                        <Link href={product ? route('admin.products.show', product.id) : route('admin.products.index')}>Cancelar</Link>
                    </Button>
                    <Button type="submit" className="btn-brand" disabled={processing || data.variants.length === 0}>
                        {processing ? <LoaderCircle className="animate-spin" /> : <Save />}
                        {product ? 'Guardar cambios' : 'Crear producto'}
                    </Button>
                </div>
            </form>
        </AdminLayout>
    );
}

/** Marca tallas y colores, pone un precio y genera las filas que faltan. Sin marcar nada crea una sola fila "Único". */
function VariantGenerator({
    sizes,
    colors,
    onGenerate,
}: {
    sizes: Option[];
    colors: ColorOption[];
    onGenerate: (sizeIds: number[], colorIds: number[], price: string) => void;
}) {
    const [sizeIds, setSizeIds] = useState<number[]>([]);
    const [colorIds, setColorIds] = useState<number[]>([]);
    const [price, setPrice] = useState('');
    const toggle = (list: number[], id: number) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
    const count = Math.max(1, sizeIds.length) * Math.max(1, colorIds.length);

    const generate = () => {
        onGenerate(sizeIds, colorIds, price);
        setSizeIds([]);
        setColorIds([]);
    };

    return (
        <div className="bg-muted/30 grid gap-4 border-b p-5">
            <ChipGroup label="Tallas" empty="No hay tallas: créalas en Catálogos → Tallas.">
                {sizes.map((size) => (
                    <Chip key={size.id} selected={sizeIds.includes(size.id)} onClick={() => setSizeIds(toggle(sizeIds, size.id))}>
                        {size.name}
                    </Chip>
                ))}
            </ChipGroup>
            <ChipGroup label="Colores" empty="No hay colores: créalos en Catálogos → Colores.">
                {colors.map((color) => (
                    <Chip key={color.id} selected={colorIds.includes(color.id)} onClick={() => setColorIds(toggle(colorIds, color.id))}>
                        <ColorDot hex={color.hex} /> {color.name}
                    </Chip>
                ))}
            </ChipGroup>
            <div className="flex flex-wrap items-end gap-3">
                <div className="grid gap-2">
                    <Label htmlFor="base-price">Precio de venta (Bs)</Label>
                    <Input
                        id="base-price"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        className="num h-control w-36"
                        value={price}
                        placeholder="0.00"
                        onChange={(e) => setPrice(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                generate();
                            }
                        }}
                    />
                </div>
                <Button type="button" variant="outline" onClick={generate}>
                    <Wand2 />{' '}
                    {sizeIds.length + colorIds.length === 0 ? 'Agregar sin talla ni color' : `Generar ${count === 1 ? '1 fila' : `${count} filas`}`}
                </Button>
            </div>
        </div>
    );
}

function ChipGroup({ label, empty, children }: { label: string; empty: string; children: React.ReactNode[] }) {
    return (
        <div className="grid gap-2">
            <span className="text-sm font-medium">{label}</span>
            {children.length === 0 ? (
                <p className="text-muted-foreground text-sm">{empty}</p>
            ) : (
                <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
                    {children}
                </div>
            )}
        </div>
    );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            onClick={onClick}
            className={cn(
                'bg-card inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
                selected ? 'border-primary bg-primary/10 text-primary' : 'hover:border-primary/40',
            )}
        >
            {children}
        </button>
    );
}

function Field({
    label,
    htmlFor,
    error,
    className,
    children,
}: {
    label: string;
    htmlFor: string;
    error?: string;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div className={cn('grid content-start gap-2', className)}>
            <Label htmlFor={htmlFor}>{label}</Label>
            {children}
            <InputError message={error} />
        </div>
    );
}

function Suggestions({ id, options }: { id: string; options: string[] }) {
    return (
        <datalist id={id}>
            {options.map((option) => (
                <option key={option} value={option} />
            ))}
        </datalist>
    );
}
