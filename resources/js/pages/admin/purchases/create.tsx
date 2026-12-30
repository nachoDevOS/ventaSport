/*
 * PÁGINA: Nueva compra  (ruta /admin/purchases/create)
 *
 * 1. Sucursal, proveedor y factura. 2. Se busca el producto y se carga TODA su curva de tallas de una vez: cada talla con su
 * cantidad (las que quedan en 0 no se guardan) y un costo por producto que se puede cambiar por talla.
 * Escanear el código de una talla suma 1 en su fila.
 */
import { DataTable, Td, Th } from '@/components/admin/common/data-table';
import { PageHeader } from '@/components/admin/common/page-header';
import { QuantityInput } from '@/components/admin/common/quantity-input';
import { ActionButton } from '@/components/admin/common/row-actions';
import { SearchPicker } from '@/components/admin/common/search-picker';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { ProductPhoto, unitsText, VariantTag, variantText } from '@/components/admin/products/variant-parts';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import AdminLayout from '@/layouts/admin/admin-layout';
import { money, today } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type Option, type ProductLookup, type VariantLookup } from '@/types/admin/store';
import { Head, Link, useForm } from '@inertiajs/react';
import { LoaderCircle, PackagePlus, Save, ShoppingBag, Trash2 } from 'lucide-react';
import { FormEventHandler } from 'react';

type Line = { product: ProductLookup; variant: VariantLookup; quantity: string; unit_cost: string };

const lineTotal = (line: Line) => Math.round(Number(line.quantity || 0) * Number(line.unit_cost || 0) * 100) / 100;

export default function PurchaseCreate({ branches, suppliers }: { branches: Option[]; suppliers: Option[] }) {
    const { data, setData, post, processing, errors, transform } = useForm({
        branch_id: branches.length === 1 ? String(branches[0].id) : '',
        supplier_id: '',
        invoice_number: '',
        purchased_at: today(),
        note: '',
        lines: [] as Line[],
    });
    const err = errors as Record<string, string | undefined>;
    // Solo viajan las tallas con cantidad; los errores vuelven con la posición de esta lista
    const filled = data.lines.filter((line) => Number(line.quantity) > 0);
    const units = filled.reduce((sum, line) => sum + Number(line.quantity), 0);
    const total = filled.reduce((sum, line) => sum + lineTotal(line), 0);
    const missingCost = filled.some((line) => line.unit_cost === '');

    transform((d) => ({
        branch_id: d.branch_id,
        supplier_id: d.supplier_id,
        invoice_number: d.invoice_number,
        purchased_at: d.purchased_at,
        note: d.note,
        items: d.lines
            .filter((line) => Number(line.quantity) > 0)
            .map((line) => ({ product_variant_id: line.variant.id, quantity: line.quantity, unit_cost: line.unit_cost })),
    }));

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.purchases.store'));
    };

    /** Agrega el producto con todas sus tallas. Escaneado: suma 1 a esa talla. */
    const addProduct = (product: ProductLookup) => {
        const present = data.lines.some((line) => line.product.id === product.id);
        const lines = present
            ? data.lines
            : [
                  ...data.lines,
                  ...product.variants.map((variant) => ({
                      product,
                      variant,
                      quantity: '',
                      unit_cost: variant.cost ? String(Math.round(variant.cost * 100) / 100) : '',
                  })),
              ];
        setData(
            'lines',
            lines.map((line) =>
                line.variant.id === product.scanned_variant_id ? { ...line, quantity: String(Number(line.quantity || 0) + 1) } : line,
            ),
        );
    };

    const setLine = (variantId: number, changes: Partial<Line>) =>
        setData(
            'lines',
            data.lines.map((line) => (line.variant.id === variantId ? { ...line, ...changes } : line)),
        );
    const setProductCost = (productId: number, unit_cost: string) =>
        setData(
            'lines',
            data.lines.map((line) => (line.product.id === productId ? { ...line, unit_cost } : line)),
        );
    const products = [...new Map(data.lines.map((line) => [line.product.id, line.product])).values()];

    return (
        <AdminLayout
            breadcrumbs={[
                { title: 'Compras', href: route('admin.purchases.index') },
                { title: 'Nueva compra', href: '#' },
            ]}
        >
            <Head title="Nueva compra" />
            <form onSubmit={submit} className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                <PageHeader icon={ShoppingBag} title="Nueva compra" description="Al guardar, el stock sube y el costo promedio se recalcula." />

                <Panel>
                    <PanelHeader title="Datos de la compra" />
                    <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="grid content-start gap-2">
                            <Label htmlFor="branch_id">Sucursal que recibe</Label>
                            <SimpleSelect
                                id="branch_id"
                                options={branches}
                                value={data.branch_id}
                                // El stock y el costo que se muestran son de la sucursal: con productos cargados no se cambia
                                disabled={data.lines.length > 0}
                                onChange={(value) => setData('branch_id', value)}
                            />
                            <InputError message={errors.branch_id} />
                        </div>
                        <div className="grid content-start gap-2">
                            <Label htmlFor="supplier_id">Proveedor</Label>
                            <SimpleSelect
                                id="supplier_id"
                                options={suppliers}
                                value={data.supplier_id}
                                onChange={(value) => setData('supplier_id', value)}
                            />
                            <InputError message={errors.supplier_id} />
                        </div>
                        <div className="grid content-start gap-2">
                            <Label htmlFor="purchased_at">Fecha</Label>
                            <Input
                                id="purchased_at"
                                type="date"
                                max={today()}
                                value={data.purchased_at}
                                onChange={(e) => setData('purchased_at', e.target.value)}
                            />
                            <InputError message={errors.purchased_at} />
                        </div>
                        <div className="grid content-start gap-2">
                            <Label htmlFor="invoice_number">N° de factura o nota</Label>
                            <Input
                                id="invoice_number"
                                value={data.invoice_number}
                                onChange={(e) => setData('invoice_number', e.target.value)}
                                placeholder="Opcional"
                            />
                            <InputError message={errors.invoice_number} />
                        </div>
                    </div>
                </Panel>

                {data.branch_id ? (
                    <SearchPicker<ProductLookup>
                        autoFocus
                        url={(q) => route('admin.products.search', { q, branch: data.branch_id })}
                        onPick={addProduct}
                        itemKey={(product) => product.id}
                        placeholder="Buscar producto o escanear código para agregarlo…"
                        listClassName="max-h-96 divide-y"
                        renderItem={(product) => (
                            <div className="flex items-center gap-3">
                                <ProductPhoto path={product.image} name={product.name} type={product.type} className="size-10" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-semibold">{product.name}</p>
                                    <p className="text-muted-foreground truncate text-xs">
                                        {[product.team, product.brand, product.category].filter(Boolean).join(' · ')}
                                    </p>
                                </div>
                                <span className="num text-muted-foreground text-xs">Stock: {product.stock.toLocaleString('es')}</span>
                            </div>
                        )}
                    />
                ) : (
                    <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-center text-sm">
                        Elige primero la sucursal que recibe para buscar productos.
                    </p>
                )}

                {products.map((product) => {
                    const lines = data.lines.filter((line) => line.product.id === product.id);
                    return (
                        <Panel key={product.id} className="overflow-hidden">
                            <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
                                <ProductPhoto path={product.image} name={product.name} type={product.type} className="size-10" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-semibold">{product.name}</p>
                                    <p className="text-muted-foreground num text-xs">
                                        {unitsText(lines.reduce((sum, line) => sum + Number(line.quantity || 0), 0))} ·{' '}
                                        {money(lines.reduce((sum, line) => sum + lineTotal(line), 0))}
                                    </p>
                                </div>
                                <label className="flex items-center gap-2 text-sm">
                                    <span className="text-muted-foreground">Mismo costo (Bs)</span>
                                    <Input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        inputMode="decimal"
                                        className="num h-9 w-28"
                                        placeholder="0.00"
                                        onChange={(e) => setProductCost(product.id, e.target.value)}
                                    />
                                </label>
                                <ActionButton
                                    icon={Trash2}
                                    label="Quitar producto"
                                    tone="danger"
                                    onClick={() =>
                                        setData(
                                            'lines',
                                            data.lines.filter((line) => line.product.id !== product.id),
                                        )
                                    }
                                />
                            </div>
                            <DataTable
                                stack={false}
                                head={
                                    <>
                                        <Th>Talla y color</Th>
                                        <Th align="right">Stock actual</Th>
                                        <Th>Cantidad</Th>
                                        <Th>Costo por unidad (Bs)</Th>
                                        <Th align="right">Precio de venta</Th>
                                        <Th align="right">Subtotal</Th>
                                    </>
                                }
                            >
                                {lines.map((line) => {
                                    const position = filled.indexOf(line);
                                    const label = variantText(line.variant.size, line.variant.color);
                                    const noProfit = line.unit_cost !== '' && Number(line.unit_cost) >= line.variant.price;
                                    return (
                                        <tr key={line.variant.id} className={cn(position >= 0 && 'bg-primary/5')}>
                                            <Td>
                                                <VariantTag size={line.variant.size} color={line.variant.color} hex={line.variant.hex} />
                                            </Td>
                                            <Td align="right" className="text-muted-foreground">
                                                {line.variant.stock.toLocaleString('es')}
                                            </Td>
                                            <Td>
                                                <QuantityInput
                                                    min={0}
                                                    className="num h-9 w-24"
                                                    placeholder="0"
                                                    aria-label={`Cantidad de ${label}`}
                                                    value={line.quantity}
                                                    onChange={(quantity) => setLine(line.variant.id, { quantity })}
                                                />
                                                <InputError message={position >= 0 ? err[`items.${position}.quantity`] : undefined} />
                                            </Td>
                                            <Td>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    inputMode="decimal"
                                                    className="num h-9 w-28"
                                                    placeholder="0.00"
                                                    aria-label={`Costo de ${label}`}
                                                    value={line.unit_cost}
                                                    onChange={(e) => setLine(line.variant.id, { unit_cost: e.target.value })}
                                                />
                                                {noProfit && (
                                                    <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                                                        No deja ganancia con este precio.
                                                    </p>
                                                )}
                                                <InputError message={position >= 0 ? err[`items.${position}.unit_cost`] : undefined} />
                                            </Td>
                                            <Td align="right">{money(line.variant.price)}</Td>
                                            <Td align="right" className="font-medium">
                                                {position >= 0 ? money(lineTotal(line)) : '—'}
                                            </Td>
                                        </tr>
                                    );
                                })}
                            </DataTable>
                        </Panel>
                    );
                })}
                {products.length === 0 && (
                    <Panel>
                        <div className="text-muted-foreground flex flex-col items-center gap-2 py-14 text-sm">
                            <PackagePlus className="size-7" />
                            Busca un producto para cargar sus tallas.
                        </div>
                    </Panel>
                )}

                <Panel className="grid items-end gap-4 p-5 lg:grid-cols-[1fr_auto]">
                    <div className="grid gap-2">
                        <Label htmlFor="note">Observación</Label>
                        <Input id="note" value={data.note} onChange={(e) => setData('note', e.target.value)} placeholder="Opcional" />
                        <InputError message={errors.note} />
                        <InputError message={err.items} />
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-6">
                        <div className="text-right">
                            <p className="text-muted-foreground num text-xs">{unitsText(units)}</p>
                            <p className="num font-display text-2xl font-bold">{money(total)}</p>
                        </div>
                        <div className="flex gap-2">
                            <Button asChild type="button" variant="outline">
                                <Link href={route('admin.purchases.index')}>Cancelar</Link>
                            </Button>
                            <Button
                                type="submit"
                                className="btn-brand"
                                disabled={processing || units === 0 || missingCost || !data.supplier_id || !data.branch_id}
                            >
                                {processing ? <LoaderCircle className="animate-spin" /> : <Save />} Registrar compra
                            </Button>
                        </div>
                    </div>
                </Panel>
            </form>
        </AdminLayout>
    );
}
