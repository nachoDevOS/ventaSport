/*
 * PÁGINA: Punto de venta  (ruta /admin/pos)
 *
 * 1. Buscar (nombre, equipo, marca, deporte o código de barras con lector). "3*camiseta" pide 3.
 *    F2 vuelve al buscador, F4 va al monto del pago. El carrito sobrevive a recargar la página (useForm con clave).
 * 2. Qué tallas lleva (VariantDialog): se elige el color y se pone cuántas de cada talla con − / +.
 *    Escaneado o con una sola talla y color se agrega directo.
 * 3. Cliente (opcional), descuento general (con permiso) y forma de pago: Efectivo, QR o Mixto.
 * El precio y el stock finales los confirma Laravel (SaleService) al cobrar.
 */
import { DocStatus } from '@/components/admin/common/doc-status';
import { blockFractionKeys } from '@/components/admin/common/quantity-input';
import { SearchPicker } from '@/components/admin/common/search-picker';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import { ColorDot, ProductIcon, ProductPhoto, unitsText, VariantTag, variantText } from '@/components/admin/products/variant-parts';
import { SaleDoneBanner } from '@/components/admin/sales/sale-done-banner';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { money } from '@/lib/format';
import { useStorageUrl } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { type CashSession, type ProductLookup, type VariantLookup } from '@/types/admin/store';
import { Head, Link, useForm } from '@inertiajs/react';
import {
    BadgePercent,
    Banknote,
    LoaderCircle,
    Medal,
    Minus,
    PackageOpen,
    Pencil,
    Plus,
    QrCode,
    Ruler,
    ScanBarcode,
    Search,
    ShoppingCart,
    Tag,
    Tags,
    Trash2,
    TriangleAlert,
    Trophy,
    Undo2,
    UserPlus,
    UserRound,
    Users,
    X,
    type LucideIcon,
} from 'lucide-react';
import { FormEventHandler, useEffect, useRef, useState } from 'react';

interface Props {
    session: CashSession;
    paymentMethods: Record<string, string>;
    /** Tope del descuento general (% del subtotal). config/tienda.php → discount_limit */
    discountLimit: number;
}

/** Una fila del carrito: una talla y color de un producto (product trae las demás tallas, para "Cambiar"). */
type CartLine = { product: ProductLookup; variant: VariantLookup; quantity: number };
/** Cuántas lleva de cada talla: { id de la variante: cantidad }. */
type Quantities = Record<number, number>;
/** Producto abierto en la ventana de tallas, con lo que ya trae puesto. step: lo que suma cada "+" sobre una talla vacía. */
type Choosing = { product: ProductLookup; initial: Quantities; editing: boolean; step: number };
/** Descuento general de la venta (el "descuento adicional" de una factura): monto en Bs y su motivo. */
type GeneralDiscount = { amount: number; reason: string };
/** Cómo paga: solo efectivo, solo QR o mixto (una parte por QR y el resto en efectivo). */
type PayMode = 'efectivo' | 'qr' | 'mixto';
type CustomerLookup = { code: string; name: string; document: string | null };

const round = (n: number) => Math.round(n * 100) / 100;

/** "3*camiseta", "3x camiseta", "3 × camiseta" → { quantity: 3, text: 'camiseta' }; sin prefijo, cantidad 1. */
function parseQuantity(query: string): { quantity: number; text: string } {
    const match = query.match(/^\s*(\d{1,3})\s*[*x×]\s*(.*)$/i);
    const quantity = match ? Number(match[1]) : 1;
    return quantity >= 1 && match ? { quantity, text: match[2].trim() } : { quantity: 1, text: query.trim() };
}

/** Importe de una línea del carrito. */
const lineTotal = (line: CartLine) => round(line.variant.price * line.quantity);

/**
 * Pagos que viajan a Laravel según el modo: efectivo → lo entregado; QR → el total; mixto → las dos partes, que suman
 * justo el total. El servidor guarda el efectivo sin el cambio.
 */
function paymentsOf(payment: { mode: PayMode; cash: string; qr: string; reference: string }, total: number) {
    const qr = payment.mode === 'qr' ? total : payment.mode === 'mixto' ? round(Number(payment.qr || 0)) : 0;
    const cash = payment.mode === 'qr' ? 0 : round(Number(payment.cash || 0));
    return [
        ...(qr > 0 ? [{ method: 'qr', amount: qr, reference: payment.reference || null }] : []),
        ...(cash > 0 ? [{ method: 'efectivo', amount: cash, reference: null }] : []),
    ];
}

/** Cómo arranca cada cobro: en efectivo y sin montos. */
const NEW_PAYMENT = { mode: 'efectivo' as PayMode, cash: '', qr: '', reference: '' };

/** Pago mixto: lo que le toca al otro medio de pago. Vacío si no se escribió monto o si ya no queda nada por cobrar. */
function mixedRemainder(total: number, amount: string): string {
    const remainder = round(total - round(Number(amount || 0)));
    return amount !== '' && remainder > 0 ? remainder.toFixed(2) : '';
}

/** Billetes de Bolivia para sugerir con cuánto paga el cliente. */
const BILLS = [10, 20, 50, 100, 200];

/** Montos con los que probablemente paga en efectivo: el siguiente múltiplo de cada billete por encima del total (máx. 4). */
function cashSuggestions(total: number): number[] {
    if (total <= 0) {
        return [];
    }
    const amounts = BILLS.map((bill) => Math.ceil(total / bill) * bill).filter((amount) => amount > total);
    return [...new Set(amounts)].sort((a, b) => a - b).slice(0, 4);
}

export default function Pos({ session, paymentMethods, discountLimit }: Props) {
    const can = useCan();
    const search = useRef<HTMLInputElement>(null);
    // Primer campo del cobro (F4): el efectivo (también en mixto) o el N° de operación (QR)
    const payAmount = useRef<HTMLInputElement>(null);
    // Cantidad escrita antes del producto ("3*camiseta"): la toma el buscador al pedir resultados
    const [pendingQuantity, setPendingQuantity] = useState(1);
    // Última línea agregada: destella en el carrito (la clave cambia en cada agregado para repetir el destello)
    const [flash, setFlash] = useState<{ id: number; key: number } | null>(null);
    // Producto en la ventana "¿qué tallas lleva?" (null = cerrada)
    const [choosing, setChoosing] = useState<Choosing | null>(null);
    // Datos del cliente: opcionales, plegados hasta que el cajero los pida (o si ya hay alguno puesto)
    const [showCustomer, setShowCustomer] = useState(false);
    // Ventana "Descuento a la venta" abierta
    const [discounting, setDiscounting] = useState(false);
    // Con clave: si se recarga la página no se pierde el carrito a medio cobrar
    const { data, setData, transform, post, processing, errors, reset } = useForm('pos-cart', {
        cart: [] as CartLine[],
        customer_code: null as string | null,
        customer_name: '',
        customer_document: '',
        // cash = efectivo que entrega el cliente · qr = monto por QR (en mixto) · reference = N° de operación del QR
        payment: NEW_PAYMENT,
        discount: null as GeneralDiscount | null,
    });
    const err = errors as Record<string, string | undefined>;

    // Lo que viaja a Laravel (SaleController@store)
    transform((d) => ({
        items: d.cart.map((line) => ({ product_variant_id: line.variant.id, quantity: line.quantity })),
        payments: paymentsOf(d.payment, round(d.cart.reduce((sum, line) => sum + lineTotal(line), 0) - (d.discount?.amount ?? 0))),
        discount: d.discount?.amount ?? 0,
        discount_reason: d.discount?.reason ?? null,
        customer_code: d.customer_code,
        customer_name: d.customer_name,
        customer_document: d.customer_document,
    }));

    // F2: volver al buscador desde cualquier parte (para el siguiente cliente)
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'F2') {
                e.preventDefault();
                search.current?.focus();
            } else if (e.key === 'F4') {
                e.preventDefault();
                payAmount.current?.focus();
                payAmount.current?.select();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Como en una factura: Subtotal (suma de los productos, precio × cantidad) − Descuento general = Total
    const subtotal = round(data.cart.reduce((sum, line) => sum + lineTotal(line), 0));
    const generalDiscount = data.discount?.amount ?? 0;
    const discountOverLimit = generalDiscount > round((subtotal * discountLimit) / 100);
    const total = round(Math.max(0, subtotal - generalDiscount));
    const { mode } = data.payment;
    // Por QR: todo en QR; en mixto, la parte que no se paga en efectivo
    const qrAmount = mode === 'qr' ? total : mode === 'mixto' ? round(Number(data.payment.qr || 0)) : 0;
    const cashGiven = mode === 'qr' ? 0 : round(Number(data.payment.cash || 0));
    const paid = round(qrAmount + cashGiven);
    const change = round(paid - total);
    const customerOpen = showCustomer || data.customer_code !== null || data.customer_name !== '' || data.customer_document !== '';
    const unitsInCart = (productId: number) => data.cart.filter((l) => l.product.id === productId).reduce((s, l) => s + l.quantity, 0);
    const totalUnits = data.cart.reduce((sum, line) => sum + line.quantity, 0);
    const missingStock = data.cart.some((line) => line.quantity > line.variant.stock);

    const addLine = (product: ProductLookup, variant: VariantLookup, quantity = 1) => {
        const existing = data.cart.findIndex((l) => l.variant.id === variant.id);
        if (existing >= 0) {
            setQuantity(existing, data.cart[existing].quantity + quantity);
        } else {
            // Otra talla de un producto que ya está: va debajo de las suyas (se ven juntas)
            const after = data.cart.findLastIndex((l) => l.product.id === product.id) + 1 || data.cart.length;
            setData('cart', [...data.cart.slice(0, after), { product, variant, quantity }, ...data.cart.slice(after)]);
        }
        setFlash({ id: variant.id, key: Date.now() });
        setPendingQuantity(1);
        search.current?.focus();
    };

    const setQuantity = (index: number, quantity: number) => {
        if (quantity < 1) return;
        setData(
            'cart',
            data.cart.map((line, i) => (i === index ? { ...line, quantity } : line)),
        );
    };

    /** Cambia las tallas del producto por las elegidas en la ventana, en el lugar de la primera (o al final si no estaba). Vacía = lo quita. */
    const setProductLines = (product: ProductLookup, quantities: Quantities) => {
        const first = data.cart.findIndex((line) => line.product.id === product.id);
        const others = data.cart.filter((line) => line.product.id !== product.id);
        const at = first >= 0 ? first : others.length;
        const chosen = product.variants
            .filter((variant) => (quantities[variant.id] ?? 0) > 0)
            .map((variant) => ({ product, variant, quantity: quantities[variant.id] }));
        setData('cart', [...others.slice(0, at), ...chosen, ...others.slice(at)]);
        if (chosen.length > 0) {
            setFlash({ id: chosen[0].variant.id, key: Date.now() });
        }
    };

    /** Abre "¿qué tallas lleva?" con lo que ya hay en el carrito de ese producto. */
    const openChooser = (product: ProductLookup, step = 1) => {
        const lines = data.cart.filter((line) => line.product.id === product.id);
        setChoosing({
            product,
            initial: Object.fromEntries(lines.map((line) => [line.variant.id, line.quantity])),
            editing: lines.length > 0,
            step,
        });
        setPendingQuantity(1);
    };

    /** Cierra la ventana y deja el cursor en el buscador para el siguiente producto. */
    const closeChooser = () => {
        setChoosing(null);
        requestAnimationFrame(() => search.current?.focus());
    };

    /** Elegido en el buscador: escaneado o con una sola talla va directo al carrito; si no, se pregunta qué tallas. */
    const pickProduct = (product: ProductLookup) => {
        const direct =
            product.variants.find((variant) => variant.id === product.scanned_variant_id) ??
            (product.variants.length === 1 ? product.variants[0] : null);
        if (direct) {
            addLine(product, direct, pendingQuantity);
        } else {
            openChooser(product, pendingQuantity);
        }
    };

    const setPayment = (field: keyof typeof data.payment, value: string) => setData('payment', { ...data.payment, [field]: value });

    /** Pago mixto: al escribir el efectivo, el QR se completa con lo que falta (y al revés). Siempre suman el total: no hay cambio. */
    const setMixedAmount = (field: 'qr' | 'cash', value: string) =>
        setData('payment', { ...data.payment, [field]: value, [field === 'qr' ? 'cash' : 'qr']: mixedRemainder(total, value) });

    // Pago mixto: si cambia el total (carrito o descuento), el efectivo se queda y el QR completa lo que falta
    useEffect(() => {
        if (mode === 'mixto' && data.payment.cash !== '') {
            setData('payment', { ...data.payment, qr: mixedRemainder(total, data.payment.cash) });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [total]);

    // Al entrar o recargar se recupera el carrito, pero el cobro vuelve a Efectivo: no se arrastra el medio de pago anterior
    useEffect(() => setData('payment', NEW_PAYMENT), [setData]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.sales.store'), {
            preserveState: true,
            onSuccess: () => {
                reset();
                setShowCustomer(false);
                search.current?.focus();
            },
        });
    };

    const blocker =
        data.cart.length === 0
            ? 'Agrega al menos un producto'
            : missingStock
              ? 'Hay productos que piden más de lo que hay en stock'
              : discountOverLimit
                ? `El descuento pasa del ${discountLimit}% del subtotal: ajústalo`
                : mode === 'mixto' && (qrAmount <= 0 || cashGiven <= 0)
                  ? 'En pago mixto, el efectivo y el QR deben ser mayores a 0 y menores al total'
                  : change < 0
                    ? `Falta cobrar ${money(Math.abs(change))}`
                    : null;

    return (
        <AdminLayout breadcrumbs={[{ title: 'Punto de venta', href: route('admin.pos') }]}>
            <Head title="Punto de venta" />
            <SaleDoneBanner />
            <form onSubmit={submit} className="grid w-full flex-1 items-start gap-6 p-4 md:p-6 xl:grid-cols-[1fr_25rem]">
                {/* IZQUIERDA: búsqueda + carrito */}
                <div className="flex min-w-0 flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h1 className="font-display flex items-center gap-3 text-xl font-semibold">
                            <span className="from-primary flex size-10 items-center justify-center rounded-xl bg-gradient-to-br to-sky-500 text-white shadow-md shadow-sky-500/25">
                                <ShoppingCart className="size-5" />
                            </span>
                            Punto de venta
                        </h1>
                        <Link
                            href={route('admin.cash.index')}
                            className="text-muted-foreground bg-card ring-border hover:text-foreground flex items-center gap-2 rounded-full px-3 py-1 text-sm ring-1 transition-colors"
                        >
                            {session.cash_register.name} · {session.branch.name} <DocStatus status="abierta" />
                        </Link>
                    </div>

                    <SearchPicker<ProductLookup>
                        inputRef={search}
                        autoFocus
                        minLength={1}
                        url={(q) => {
                            const { quantity, text } = parseQuantity(q);
                            setPendingQuantity(quantity);
                            return route('admin.pos.search', { q: text });
                        }}
                        onPick={pickProduct}
                        isDisabled={(product) => product.stock === 0}
                        itemKey={(product) => product.id}
                        placeholder="Buscar producto, equipo, marca, deporte o escanear código…"
                        listClassName="max-h-[36rem] divide-y"
                        renderItem={(product) => <ProductResult product={product} quantity={pendingQuantity} inCart={unitsInCart(product.id)} />}
                    />

                    <Panel className="flex-1 overflow-hidden">
                        {data.cart.length === 0 ? (
                            <EmptyCart />
                        ) : (
                            <>
                                <div className="flex items-center justify-between border-b px-4 py-2.5">
                                    <p className="flex items-center gap-2 text-sm font-semibold">
                                        <ShoppingCart className="text-primary size-4" />
                                        Carrito
                                        <span className="bg-primary/10 text-primary num rounded-full px-2 py-0.5 text-xs">
                                            {unitsText(totalUnits)}
                                        </span>
                                    </p>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="text-muted-foreground hover:text-destructive h-7"
                                        onClick={() => setData((d) => ({ ...d, cart: [], discount: null }))}
                                    >
                                        <Trash2 className="size-3.5" /> Vaciar
                                    </Button>
                                </div>
                                {/* Encabezado de columnas (mismas medidas que CartProduct) */}
                                <div className="text-muted-foreground hidden grid-cols-[1fr_8.5rem_9.5rem_2rem] gap-4 border-b px-4 py-1.5 text-[11px] font-medium tracking-wide uppercase sm:grid">
                                    <span>Producto</span>
                                    <span className="text-center">Cantidad</span>
                                    <span className="text-right">Importe</span>
                                    <span />
                                </div>
                                <ul className="divide-y">
                                    {data.cart.map((line, index) => (
                                        <CartProduct
                                            key={line.variant.id}
                                            position={index + 1}
                                            line={line}
                                            flashKey={flash?.id === line.variant.id ? flash.key : null}
                                            onQuantity={(quantity) => setQuantity(index, quantity)}
                                            onEdit={() => openChooser(line.product)}
                                            onRemove={() =>
                                                setData(
                                                    'cart',
                                                    data.cart.filter((l) => l.variant.id !== line.variant.id),
                                                )
                                            }
                                        />
                                    ))}
                                </ul>
                            </>
                        )}
                    </Panel>
                    <InputError message={err.items} />
                </div>

                {discounting && (
                    <GeneralDiscountDialog
                        base={subtotal}
                        current={data.discount}
                        limit={discountLimit}
                        onApply={(discount) => {
                            setData('discount', discount);
                            setDiscounting(false);
                        }}
                        onReset={() => {
                            setData('discount', null);
                            setDiscounting(false);
                        }}
                        onClose={() => setDiscounting(false)}
                    />
                )}

                {choosing && (
                    <VariantDialog
                        {...choosing}
                        onConfirm={(quantities) => {
                            setProductLines(choosing.product, quantities);
                            closeChooser();
                        }}
                        onClose={closeChooser}
                    />
                )}

                {/* DERECHA: cliente, pago y cobro (queda fija al bajar) */}
                <div className="flex flex-col gap-4 xl:sticky xl:top-4">
                    <Panel>
                        <PanelHeader
                            title="Cliente"
                            description={customerOpen ? 'Opcional: sin datos sale a nombre de S/N.' : 'Opcional · la venta sale a nombre de S/N.'}
                            aside={
                                !data.customer_code && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setShowCustomer(!customerOpen);
                                            if (customerOpen) {
                                                setData((d) => ({ ...d, customer_name: '', customer_document: '' }));
                                            }
                                        }}
                                    >
                                        {customerOpen ? (
                                            <>
                                                <X /> Quitar
                                            </>
                                        ) : (
                                            <>
                                                <UserPlus /> Agregar
                                            </>
                                        )}
                                    </Button>
                                )
                            }
                        />
                        {customerOpen && (
                            <div className="animate-in fade-in slide-in-from-top-1 grid gap-3 p-4 duration-200">
                                {data.customer_code ? (
                                    <div className="bg-primary/5 ring-primary/15 flex items-center justify-between rounded-lg px-3 py-2 text-sm ring-1">
                                        <span className="flex min-w-0 items-center gap-2">
                                            <span className="bg-primary/10 text-primary flex size-7 shrink-0 items-center justify-center rounded-full">
                                                <UserRound className="size-4" />
                                            </span>
                                            <span className="min-w-0">
                                                <span className="block truncate font-medium">{data.customer_name}</span>
                                                <span className="text-muted-foreground num block text-xs">{data.customer_document}</span>
                                            </span>
                                        </span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="size-7"
                                            onClick={() => setData((d) => ({ ...d, customer_code: null, customer_name: '', customer_document: '' }))}
                                            aria-label="Quitar cliente"
                                        >
                                            <X className="size-4" />
                                        </Button>
                                    </div>
                                ) : (
                                    <>
                                        <SearchPicker<CustomerLookup>
                                            url={(q) => route('admin.customers.search', { q })}
                                            onPick={(c) =>
                                                setData((d) => ({
                                                    ...d,
                                                    customer_code: c.code,
                                                    customer_name: c.name,
                                                    customer_document: c.document ?? '',
                                                }))
                                            }
                                            itemKey={(c) => c.code}
                                            placeholder="Buscar cliente registrado…"
                                            autoFocus={showCustomer}
                                            renderItem={(c) => (
                                                <span>
                                                    {c.name} {c.document && <span className="text-muted-foreground num">· {c.document}</span>}
                                                </span>
                                            )}
                                        />
                                        <div className="grid grid-cols-[1fr_8rem] gap-2">
                                            <Input
                                                value={data.customer_name}
                                                onChange={(e) => setData('customer_name', e.target.value)}
                                                placeholder="Nombre (S/N si vacío)"
                                            />
                                            <Input
                                                value={data.customer_document}
                                                onChange={(e) => setData('customer_document', e.target.value)}
                                                placeholder="CI / NIT"
                                            />
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                    </Panel>

                    {/* COBRO: Subtotal → Descuento → Total, cómo paga y el cambio */}
                    <Panel>
                        <PanelHeader title="Cobro" />
                        <div className="grid gap-4 p-4">
                            <dl className="grid gap-1.5 text-sm">
                                <div className="flex items-baseline justify-between">
                                    <dt className="text-muted-foreground">Subtotal</dt>
                                    <dd className="num font-medium">{money(subtotal)}</dd>
                                </div>
                                <div className="flex items-baseline justify-between gap-2">
                                    <dt className="text-muted-foreground min-w-0">
                                        {can('ventas.descontar') && subtotal > 0 ? (
                                            // Con permiso: se pone o se cambia tocando la línea
                                            <button
                                                type="button"
                                                onClick={() => setDiscounting(true)}
                                                className="text-primary hover:text-primary/80 inline-flex items-center gap-1 font-medium"
                                                title="Descuento a la venta"
                                            >
                                                Descuento <Pencil className="size-3" />
                                            </button>
                                        ) : (
                                            'Descuento'
                                        )}
                                        {data.discount && <span className="text-muted-foreground ml-1.5 text-xs">· {data.discount.reason}</span>}
                                    </dt>
                                    <dd
                                        className={cn(
                                            'num font-medium',
                                            generalDiscount > 0
                                                ? discountOverLimit
                                                    ? 'text-red-600'
                                                    : 'text-emerald-600 dark:text-emerald-400'
                                                : 'text-muted-foreground',
                                        )}
                                    >
                                        {money(generalDiscount)}
                                    </dd>
                                </div>
                                <div className="mt-1 flex items-baseline justify-between border-t pt-2.5">
                                    <dt className="font-semibold">Total</dt>
                                    <dd key={total} className="num font-display animate-in fade-in text-2xl font-bold tracking-tight duration-200">
                                        {money(total)}
                                    </dd>
                                </div>
                            </dl>

                            <PayModePicker
                                value={mode}
                                labels={paymentMethods}
                                onChange={(value) => setData('payment', { ...data.payment, mode: value, cash: '', qr: '' })}
                            />

                            {/* Solo QR: siempre es el total */}
                            {mode === 'qr' && (
                                <div className="flex items-baseline justify-between text-sm">
                                    <span className="text-muted-foreground">Monto por QR</span>
                                    <span className="num font-semibold">{money(total)}</span>
                                </div>
                            )}
                            {/* Efectivo: lo que entrega el cliente. Mixto: la parte en efectivo, y el QR se calcula solo */}
                            {mode !== 'qr' && (
                                <MoneyField
                                    label={mode === 'mixto' ? 'En efectivo' : 'Efectivo recibido'}
                                    value={data.payment.cash}
                                    onChange={(value) => (mode === 'mixto' ? setMixedAmount('cash', value) : setPayment('cash', value))}
                                    inputRef={payAmount}
                                    invalid={mode === 'mixto' && total > 0 && cashGiven >= total}
                                />
                            )}
                            {mode === 'efectivo' && total > 0 && (
                                <div className="flex flex-wrap justify-end gap-1">
                                    <QuickAmount label="Exacto" onClick={() => setPayment('cash', String(total))} highlight />
                                    {cashSuggestions(total).map((amount) => (
                                        <QuickAmount key={amount} label={money(amount)} onClick={() => setPayment('cash', String(amount))} />
                                    ))}
                                </div>
                            )}
                            {mode === 'mixto' && (
                                <MoneyField
                                    label="Por QR"
                                    value={data.payment.qr}
                                    onChange={(value) => setMixedAmount('qr', value)}
                                    invalid={total > 0 && qrAmount >= total}
                                />
                            )}
                            {mode !== 'efectivo' && (
                                <Input
                                    ref={mode === 'qr' ? payAmount : undefined}
                                    value={data.payment.reference}
                                    onChange={(e) => setPayment('reference', e.target.value)}
                                    placeholder="N° de operación del QR (opcional)"
                                    className="h-control text-sm"
                                />
                            )}
                            {mode === 'mixto' && (
                                <p className="text-muted-foreground text-xs">Escribe un monto y el otro se calcula solo. Juntos suman el total.</p>
                            )}

                            {/* Cambio (o lo que falta) */}
                            {mode === 'efectivo' && total > 0 && paid > 0 && (
                                <div
                                    className={cn(
                                        'animate-in fade-in flex items-baseline justify-between rounded-lg px-3 py-2 duration-200',
                                        change >= 0
                                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                            : 'bg-red-500/10 text-red-600 dark:text-red-400',
                                    )}
                                >
                                    <span className="text-sm font-medium">{change >= 0 ? 'Cambio' : 'Falta'}</span>
                                    <span className="num text-lg font-bold">{money(Math.abs(change))}</span>
                                </div>
                            )}
                            <InputError message={err.payments} />
                        </div>
                    </Panel>

                    <div className="grid gap-1.5">
                        <Button type="submit" className="btn-brand h-10 w-full" disabled={processing || blocker !== null}>
                            {processing ? <LoaderCircle className="animate-spin" /> : <ShoppingCart />}
                            Cobrar {money(total)}
                        </Button>
                        <p className="text-muted-foreground text-center text-xs">
                            {blocker ?? 'Al cobrar, el stock baja solo y el dinero entra a tu caja.'}
                        </p>
                    </div>
                </div>
            </form>
        </AdminLayout>
    );
}

/** Precio de un producto: uno solo, o "Bs 80,00 – 95,00" si cambia según la talla. */
function priceRange(variants: VariantLookup[]): string {
    const prices = variants.map((variant) => variant.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max ? money(min) : `${money(min)} – ${money(max, false)}`;
}

/** Colores distintos de un producto, en orden. Sin color (accesorios) queda uno solo con nombre null. */
function colorsOf(variants: VariantLookup[]): { name: string | null; hex: string | null }[] {
    const colors = new Map<string | null, { name: string | null; hex: string | null }>();
    variants.forEach((variant) => colors.set(variant.color, { name: variant.color, hex: variant.hex }));
    return [...colors.values()];
}

/** Stock de cada talla sumando sus colores: [{ size: 'M', stock: 14 }, …]. */
function sizesOf(variants: VariantLookup[]): { size: string; stock: number }[] {
    const sizes = new Map<string, { stock: number; order: number }>();
    variants.forEach((variant) => {
        if (!variant.size) return;
        const current = sizes.get(variant.size);
        sizes.set(variant.size, { stock: (current?.stock ?? 0) + variant.stock, order: variant.size_order ?? 0 });
    });
    return [...sizes.entries()].sort(([, a], [, b]) => a.order - b.order).map(([size, { stock }]) => ({ size, stock }));
}

/**
 * Resultado del buscador: foto; nombre; equipo, marca y deporte con íconos; categoría y género; tallas (tachadas si no hay)
 * y precio. A la derecha stock y "Elegir talla". Tocarlo (o Enter) pregunta qué tallas.
 */
function ProductResult({
    product,
    quantity,
    inCart,
}: {
    product: ProductLookup;
    /** Cantidad escrita antes del nombre ("3*camiseta"): se muestra para que se vea cuánto se va a pedir */
    quantity: number;
    /** Unidades de este producto que ya están en el carrito */
    inCart: number;
}) {
    const facts = [
        { icon: Users, label: 'Equipo', value: product.team },
        { icon: Medal, label: 'Marca', value: product.brand },
        { icon: Trophy, label: 'Deporte', value: product.sport },
    ].filter((fact) => fact.value);
    const scanned = product.variants.find((variant) => variant.id === product.scanned_variant_id);
    const extra = [product.category, product.gender].filter(Boolean).join(' · ');
    const sizes = sizesOf(product.variants);
    const colors = colorsOf(product.variants).filter((color) => color.name);
    const outOfStock = product.stock === 0;

    return (
        <div className="flex items-center gap-3">
            <ProductPhoto
                path={product.image}
                name={product.name}
                type={product.type}
                className={cn('size-16', outOfStock && 'opacity-50 grayscale')}
            />
            {/* Sin stock: se ve apagado (y SearchPicker no deja elegirlo) */}
            <div className={cn('grid min-w-0 flex-1 gap-1 text-left', outOfStock && 'opacity-50 grayscale')}>
                <p className="flex min-w-0 items-center gap-1.5 text-base leading-tight">
                    <Tag className="text-primary size-4 shrink-0" />
                    <span className="truncate font-bold">{product.name}</span>
                    {scanned && (
                        <span className="bg-primary/10 text-primary shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold">
                            {variantText(scanned.size, scanned.color)}
                        </span>
                    )}
                </p>
                {facts.length > 0 && (
                    <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
                        {facts.map(({ icon: Icon, label, value }) => (
                            <span key={label} className="inline-flex max-w-full min-w-0 items-start gap-1.5">
                                <Icon className="text-primary mt-0.5 size-4 shrink-0" />
                                <span className="text-foreground/70 shrink-0">{label}:</span>
                                <span className="text-foreground min-w-0 font-semibold break-words">{value}</span>
                            </span>
                        ))}
                    </p>
                )}
                {(extra || colors.length > 0) && (
                    <p className="text-foreground/75 flex min-w-0 items-center gap-2 text-sm">
                        {extra && <span className="truncate">{extra}</span>}
                        {colors.length > 0 && (
                            <span className="flex shrink-0 items-center gap-1">
                                {colors.map((color) => (
                                    <ColorDot key={color.name} hex={color.hex} name={color.name} />
                                ))}
                            </span>
                        )}
                    </p>
                )}
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="inline-flex items-center gap-1.5">
                        <Banknote className="text-primary size-4 shrink-0" />
                        <span className="text-foreground/70">Precio:</span>
                        <span className="num font-semibold">{priceRange(scanned ? [scanned] : product.variants)}</span>
                    </span>
                    {sizes.length > 0 && (
                        <span className="inline-flex flex-wrap items-center gap-1">
                            <Ruler className="text-primary mr-0.5 size-4 shrink-0" />
                            {sizes.map(({ size, stock }) => (
                                <span
                                    key={size}
                                    title={stock > 0 ? unitsText(stock) : 'Sin stock'}
                                    className={cn(
                                        'num rounded border px-1.5 text-xs font-semibold',
                                        stock === 0 && 'text-muted-foreground/60 border-dashed font-normal line-through',
                                    )}
                                >
                                    {size}
                                </span>
                            ))}
                        </span>
                    )}
                </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                {outOfStock ? (
                    <>
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-300 dark:ring-red-900">
                            <span className="size-1.5 rounded-full bg-red-500" /> Sin stock
                        </span>
                        <span className="text-muted-foreground text-[11px]">No se puede vender</span>
                    </>
                ) : (
                    <>
                        <span className="num text-muted-foreground text-xs">
                            Stock: <span className="text-foreground font-semibold">{(scanned?.stock ?? product.stock).toLocaleString('es')}</span>
                        </span>
                        {inCart > 0 && <span className="text-primary num text-[11px] font-semibold">En carrito: {inCart.toLocaleString('es')}</span>}
                        <span className="text-primary flex items-center gap-1.5 text-xs font-medium">
                            {quantity > 1 && <span className="num font-bold">×{quantity}</span>}
                            {product.variants.length > 1 && !scanned ? 'Elegir talla' : 'Agregar'}
                            <kbd className="bg-muted text-muted-foreground rounded border px-1 text-[9px] font-medium">Enter</kbd>
                        </span>
                    </>
                )}
            </div>
        </div>
    );
}

/**
 * "¿QUÉ TALLAS LLEVA?": arriba los colores (si hay varios) y abajo las tallas de ese color con su stock, precio y − / +.
 * Se pueden combinar tallas y colores en una sola vez (un equipo completo). Enter agrega.
 */
function VariantDialog({
    product,
    initial,
    editing,
    step,
    onConfirm,
    onClose,
}: Choosing & { onConfirm: (quantities: Quantities) => void; onClose: () => void }) {
    const colors = colorsOf(product.variants);
    const [quantities, setQuantities] = useState<Quantities>(initial);
    // Arranca en el color que ya está en el carrito o en el primero con stock
    const [color, setColor] = useState<string | null>(
        () =>
            (product.variants.find((variant) => initial[variant.id]) ?? product.variants.find((variant) => variant.stock > 0))?.color ??
            colors[0].name,
    );
    const list = useRef<HTMLUListElement>(null);

    const chosen = product.variants.filter((variant) => (quantities[variant.id] ?? 0) > 0);
    const units = chosen.reduce((sum, variant) => sum + quantities[variant.id], 0);
    const total = round(chosen.reduce((sum, variant) => sum + variant.price * quantities[variant.id], 0));
    const overStock = chosen.some((variant) => quantities[variant.id] > variant.stock);
    const canConfirm = (units > 0 || editing) && !overStock;
    const unitsOfColor = (name: string | null) => chosen.filter((v) => v.color === name).reduce((sum, v) => sum + quantities[v.id], 0);

    const setQuantity = (variant: VariantLookup, quantity: number) => setQuantities({ ...quantities, [variant.id]: Math.max(0, quantity) });

    /** Toca una talla vacía: pone la cantidad pedida en el buscador (1 si no se pidió ninguna); después suma de a 1. */
    const addOne = (variant: VariantLookup) => {
        const current = quantities[variant.id] ?? 0;
        setQuantity(variant, current === 0 ? Math.min(step, Math.max(1, variant.stock)) : current + 1);
    };

    const confirm = () => {
        if (canConfirm) {
            onConfirm(quantities);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className="bg-card flex max-h-[92vh] w-[calc(100%-2rem)] max-w-xl flex-col gap-0 overflow-hidden rounded-xl p-0 sm:rounded-xl"
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    const first = list.current?.querySelector<HTMLInputElement>('input:not(:disabled)');
                    first?.focus();
                    first?.select();
                }}
                onCloseAutoFocus={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                    // Enter agrega (sin enviar el formulario de la venta)
                    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
                        e.preventDefault();
                        confirm();
                    }
                }}
            >
                <div className="bg-primary h-1 shrink-0" />
                <div className="flex shrink-0 items-center gap-3 px-5 pt-5 pr-12 pb-4">
                    <ProductPhoto path={product.image} name={product.name} type={product.type} className="rounded-lg" />
                    <div className="min-w-0">
                        <DialogTitle className="truncate text-[15px] leading-snug font-bold">{product.name}</DialogTitle>
                        <DialogDescription className="num mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="bg-muted rounded-md px-1.5 py-0.5 font-medium">Stock: {unitsText(product.stock)}</span>
                            <span className="bg-muted rounded-md px-1.5 py-0.5 font-medium">{priceRange(product.variants)}</span>
                            {[product.brand, product.team].filter(Boolean).join(' · ')}
                        </DialogDescription>
                    </div>
                </div>

                <div className="grid min-h-0 gap-4 overflow-y-auto px-5 pb-5">
                    {/* Color: cada uno recuerda lo que ya se eligió */}
                    {colors.some((option) => option.name) && (
                        <div className="grid gap-1.5">
                            <span className="text-sm font-semibold">Color</span>
                            <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-1.5">
                                {colors.map((option) => {
                                    const selected = option.name === color;
                                    const count = unitsOfColor(option.name);
                                    return (
                                        <button
                                            key={option.name}
                                            type="button"
                                            role="radio"
                                            aria-checked={selected}
                                            onClick={() => setColor(option.name)}
                                            className={cn(
                                                'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                                                selected
                                                    ? 'border-primary bg-primary/5 text-primary ring-primary/20 ring-2'
                                                    : 'hover:border-primary/40 hover:bg-muted/50',
                                            )}
                                        >
                                            <ColorDot hex={option.hex} className="size-3.5" />
                                            {option.name ?? 'Sin color'}
                                            {count > 0 && (
                                                <span className="bg-primary text-primary-foreground num rounded-full px-1.5 text-[11px] font-bold">
                                                    {count}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Tallas de ese color, cada una con − / + */}
                    <div className="grid gap-1.5">
                        <div className="flex items-baseline justify-between gap-3">
                            <span className="text-sm font-semibold">¿Qué tallas lleva?</span>
                            <span className="text-muted-foreground text-xs">Toca la talla o usa − / +</span>
                        </div>
                        <ul ref={list} className="divide-y overflow-hidden rounded-lg border">
                            {product.variants
                                .filter((variant) => variant.color === color)
                                .map((variant) => {
                                    const quantity = quantities[variant.id] ?? 0;
                                    const empty = variant.stock === 0;
                                    return (
                                        <li
                                            key={variant.id}
                                            className={cn(
                                                'flex items-center gap-3 px-3 py-2 transition-colors',
                                                quantity > 0 && 'bg-primary/5',
                                                quantity > variant.stock && 'bg-red-50 dark:bg-red-950/30',
                                            )}
                                        >
                                            <button
                                                type="button"
                                                disabled={empty}
                                                onClick={() => addOne(variant)}
                                                className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-50"
                                            >
                                                <span
                                                    className={cn(
                                                        'num flex h-9 min-w-11 shrink-0 items-center justify-center rounded-md border px-2 text-sm font-bold',
                                                        quantity > 0 && 'border-primary bg-primary text-primary-foreground',
                                                    )}
                                                >
                                                    {variant.size ?? 'Única'}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="num block text-sm font-medium">{money(variant.price)}</span>
                                                    <span
                                                        className={cn(
                                                            'num block text-xs',
                                                            empty || quantity > variant.stock ? 'font-medium text-red-600' : 'text-muted-foreground',
                                                        )}
                                                    >
                                                        {empty
                                                            ? 'Sin stock'
                                                            : quantity > variant.stock
                                                              ? `Solo hay ${variant.stock.toLocaleString('es')}`
                                                              : `${variant.stock.toLocaleString('es')} en stock`}
                                                    </span>
                                                </span>
                                            </button>
                                            <div className="stepper" data-active={quantity > 0 ? 'true' : undefined}>
                                                <button
                                                    type="button"
                                                    onClick={() => setQuantity(variant, quantity - 1)}
                                                    disabled={quantity <= 0}
                                                    aria-label="Menos"
                                                >
                                                    <Minus className="size-3.5" />
                                                </button>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    className="text-sm"
                                                    value={quantity}
                                                    step={1}
                                                    inputMode="numeric"
                                                    disabled={empty}
                                                    onKeyDown={blockFractionKeys}
                                                    onChange={(e) => setQuantity(variant, Math.floor(Number(e.target.value) || 0))}
                                                    onFocus={(e) => e.target.select()}
                                                    aria-label={`Cantidad de ${variantText(variant.size, variant.color)}`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => addOne(variant)}
                                                    disabled={quantity >= variant.stock}
                                                    aria-label="Más"
                                                >
                                                    <Plus className="size-3.5" />
                                                </button>
                                            </div>
                                            {/* Lo que suma esta fila */}
                                            <span
                                                className={cn(
                                                    'num w-20 shrink-0 text-right text-sm',
                                                    quantity > 0 ? 'font-semibold' : 'text-muted-foreground/50',
                                                )}
                                            >
                                                {quantity > 0 ? money(variant.price * quantity) : '—'}
                                            </span>
                                        </li>
                                    );
                                })}
                        </ul>
                    </div>
                </div>

                <div className="bg-muted/40 grid shrink-0 gap-3 border-t px-5 py-3.5">
                    <div className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-muted-foreground text-xs">{units > 0 ? `Lleva ${unitsText(units)}` : 'Sin cantidad'}</p>
                            <p className="text-sm font-semibold">
                                {chosen.length > 0
                                    ? chosen.map((variant) => `${quantities[variant.id]} × ${variantText(variant.size, variant.color)}`).join(' + ')
                                    : editing
                                      ? 'Se quita del carrito'
                                      : '—'}
                            </p>
                        </div>
                        <div className="shrink-0 text-right">
                            <p className="text-muted-foreground text-xs">Total</p>
                            <p className="num text-2xl leading-none font-bold">{money(total)}</p>
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant={editing && units === 0 ? 'destructive' : 'default'}
                            disabled={!canConfirm}
                            onClick={confirm}
                            className="disabled:opacity-100 disabled:[--btn-bg:var(--muted)] disabled:[--btn-fg:var(--muted-foreground)]"
                        >
                            {editing && units === 0 ? 'Quitar del carrito' : editing ? 'Actualizar carrito' : 'Agregar al carrito'}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Una talla del carrito en UNA fila, como un ticket: número, foto, nombre (equipo · marca) y, debajo, la talla y el color
 * como etiqueta; a la derecha − cantidad +, el importe y quitar (aparece al pasar el mouse).
 * "Cambiar" abre la ventana con todas las tallas del producto.
 */
function CartProduct({
    position,
    line,
    flashKey,
    onQuantity,
    onEdit,
    onRemove,
}: {
    /** Número de la fila (1, 2, 3…) */
    position: number;
    line: CartLine;
    /** Cambia cada vez que se agrega o cambia el producto: dispara el destello */
    flashKey: number | null;
    onQuantity: (quantity: number) => void;
    onEdit: () => void;
    onRemove: () => void;
}) {
    const { product, variant, quantity } = line;
    const overStock = quantity > variant.stock;

    return (
        <li
            className={cn(
                'group animate-in fade-in slide-in-from-top-1 hover:bg-muted/30 relative grid grid-cols-[1fr_auto_auto] items-start gap-x-4 gap-y-2 px-4 py-3.5 transition-colors duration-200 sm:grid-cols-[1fr_8.5rem_9.5rem_2rem]',
                overStock && 'bg-red-50/60 hover:bg-red-50/60 dark:bg-red-950/20',
            )}
        >
            {flashKey !== null && (
                <span
                    key={flashKey}
                    aria-hidden
                    className="bg-primary/15 animate-out fade-out fill-mode-forwards pointer-events-none absolute inset-0 duration-1000 motion-reduce:hidden"
                />
            )}

            {/* Producto: número, foto, nombre, equipo · marca y la talla que lleva (en celular ocupa todo el ancho) */}
            <div className="col-span-3 flex min-w-0 gap-3 sm:col-span-1">
                <span className="bg-primary/10 text-primary num mt-3 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    {position}
                </span>
                {/* Al pasar el puntero: la foto en grande y la ficha completa del producto */}
                <ProductPreview line={line}>
                    <ProductPhoto
                        path={product.image}
                        name={product.name}
                        type={product.type}
                        className="hover:ring-primary/40 rounded-xl transition-shadow hover:ring-2"
                    />
                </ProductPreview>
                <div className="grid min-w-0 gap-1">
                    <p className="truncate text-[15px] leading-tight font-semibold">{product.name}</p>
                    {(product.team || product.brand) && (
                        <p className="text-muted-foreground truncate text-xs">{[product.team, product.brand].filter(Boolean).join(' · ')}</p>
                    )}
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="bg-background inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs shadow-xs">
                            <VariantTag size={variant.size} color={variant.color} hex={variant.hex} />
                            <span className="num text-muted-foreground">×</span>
                            <span className="num text-muted-foreground">{money(variant.price)}</span>
                        </span>
                        {product.variants.length > 1 && (
                            <button
                                type="button"
                                onClick={onEdit}
                                className="text-primary hover:bg-primary/10 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors"
                            >
                                <PackageOpen className="size-3.5" /> Tallas
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* − cantidad + en una sola pieza (clase .stepper de app.css), a la altura del medio del importe */}
            <div className="flex flex-col items-center gap-0.5 sm:justify-self-center sm:pt-3">
                <div className="stepper stepper-sm" data-active="true">
                    <button type="button" onClick={() => onQuantity(quantity - 1)} disabled={quantity <= 1} aria-label="Menos">
                        <Minus className="size-3.5" />
                    </button>
                    <input
                        type="number"
                        min={1}
                        className="text-sm"
                        value={quantity}
                        step={1}
                        inputMode="numeric"
                        onKeyDown={blockFractionKeys}
                        onChange={(e) => onQuantity(Math.floor(Number(e.target.value)))}
                        onFocus={(e) => e.target.select()}
                        aria-label="Cantidad"
                    />
                    <button type="button" onClick={() => onQuantity(quantity + 1)} disabled={quantity >= variant.stock} aria-label="Más">
                        <Plus className="size-3.5" />
                    </button>
                </div>
                <span className="text-muted-foreground num text-[10px]">de {variant.stock.toLocaleString('es')} en stock</span>
            </div>

            {/* Importe, siempre en el mismo orden: Precio × Cantidad = Total */}
            <dl className="grid gap-0.5 pt-1 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-muted-foreground">Precio</dt>
                    <dd className="num">{money(variant.price)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-muted-foreground">Cantidad</dt>
                    <dd className="num">× {quantity.toLocaleString('es')}</dd>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-2 border-t pt-1">
                    <dt className="font-semibold">Total</dt>
                    <dd className="num text-base font-bold">{money(lineTotal(line))}</dd>
                </div>
            </dl>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="hover:text-destructive mt-0.5 size-8 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                onClick={onRemove}
                aria-label="Quitar"
            >
                <Trash2 className="size-4" />
            </Button>

            {overStock && (
                <p className="col-span-full flex items-center gap-1.5 text-xs font-semibold text-red-600 sm:pl-[5.25rem]">
                    <TriangleAlert className="size-3.5 shrink-0" />
                    Stock insuficiente: solo hay {unitsText(variant.stock)}
                </p>
            )}
        </li>
    );
}

/**
 * FICHA AL PASAR EL PUNTERO por la foto de un producto del carrito: la foto en grande y todo lo del producto
 * (equipo, marca, deporte, categoría, código, y el stock de cada talla del mismo color).
 * Sale fuera del carrito (Tooltip de Radix), así no se corta.
 */
function ProductPreview({ line, children }: { line: CartLine; children: React.ReactNode }) {
    const { product, variant } = line;
    const imageUrl = useStorageUrl();
    const url = imageUrl(product.image);
    const sameColor = product.variants.filter((option) => option.color === variant.color);
    const details: { icon: LucideIcon; label: string; value: string | null }[] = [
        { icon: Users, label: 'Equipo', value: product.team },
        { icon: Medal, label: 'Marca', value: product.brand },
        { icon: Trophy, label: 'Deporte', value: product.sport },
        { icon: Tags, label: 'Categoría', value: product.category },
        { icon: UserRound, label: 'Para', value: product.gender },
        { icon: ScanBarcode, label: 'Código', value: variant.barcode ?? variant.sku },
    ];

    return (
        <TooltipProvider delayDuration={200}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <span className="cursor-zoom-in">{children}</span>
                </TooltipTrigger>
                <TooltipContent
                    side="right"
                    align="start"
                    sideOffset={10}
                    collisionPadding={16}
                    className="bg-popover text-popover-foreground w-80 rounded-xl border p-0 text-left text-sm font-normal shadow-xl"
                >
                    {/* Foto grande */}
                    <div className="bg-muted/60 flex h-44 items-center justify-center border-b">
                        {url ? (
                            <img src={url} alt={product.name} className="size-full object-contain p-2" />
                        ) : (
                            <ProductIcon type={product.type} className="text-muted-foreground/40 size-14" />
                        )}
                    </div>

                    <div className="grid gap-3 p-4">
                        <div className="grid gap-1.5">
                            <p className="text-base leading-tight font-bold">{product.name}</p>
                            <VariantTag size={variant.size} color={variant.color} hex={variant.hex} className="text-xs" />
                        </div>

                        {/* Datos del producto (solo los que tiene) */}
                        <dl className="grid gap-1.5 text-xs">
                            {details
                                .filter((d) => d.value)
                                .map((d) => (
                                    <div key={d.label} className="flex items-center gap-2">
                                        <d.icon className="text-primary size-3.5 shrink-0" />
                                        <dt className="text-muted-foreground w-20 shrink-0">{d.label}</dt>
                                        <dd className="num min-w-0 truncate font-medium">{d.value}</dd>
                                    </div>
                                ))}
                        </dl>

                        {/* Tallas del mismo color, con su stock */}
                        {sameColor.some((option) => option.size) && (
                            <div className="grid gap-1.5">
                                <p className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase">
                                    <Ruler className="size-3.5" /> Tallas {variant.color && `en ${variant.color.toLowerCase()}`}
                                </p>
                                <div className="flex flex-wrap gap-1">
                                    {sameColor.map((option) => (
                                        <span
                                            key={option.id}
                                            className={cn(
                                                'num rounded-md border px-2 py-1 text-xs',
                                                option.id === variant.id && 'border-primary bg-primary/10 text-primary',
                                                option.stock === 0 && 'text-muted-foreground/60 border-dashed',
                                            )}
                                        >
                                            <strong>{option.size}</strong> · {option.stock.toLocaleString('es')}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-muted/50 rounded-lg px-2.5 py-2">
                                <p className="text-muted-foreground">Precio</p>
                                <p className="num font-semibold">{money(variant.price)}</p>
                            </div>
                            <div className="bg-muted/50 rounded-lg px-2.5 py-2">
                                <p className="text-muted-foreground">Stock aquí</p>
                                <p className="num font-semibold">{unitsText(variant.stock)}</p>
                            </div>
                        </div>
                    </div>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

/** Carrito vacío: cómo empezar (escanear, buscar, por equipo). */
function EmptyCart() {
    const tips: { icon: LucideIcon; title: string; text: string }[] = [
        { icon: ScanBarcode, title: 'Escanea', text: 'el código de barras con el lector' },
        { icon: Search, title: 'Busca', text: 'por nombre, marca o categoría' },
        { icon: Trophy, title: 'Por equipo o deporte', text: '"Bolívar", "fútbol", "vóley"…' },
    ];
    return (
        <div className="flex h-full min-h-72 flex-col items-center justify-center gap-5 p-6 text-center">
            <div className="relative">
                <div className="bg-primary/20 absolute inset-0 animate-pulse rounded-full blur-xl motion-reduce:animate-none" />
                <span className="from-primary relative flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br to-sky-500 text-white shadow-lg shadow-sky-500/30">
                    <ShoppingCart className="size-7" />
                </span>
            </div>
            <div>
                <p className="font-display text-lg font-semibold">Listo para vender</p>
                <p className="text-muted-foreground text-sm">Agrega productos al carrito para empezar.</p>
            </div>
            <div className="grid w-full max-w-xl gap-2 sm:grid-cols-3">
                {tips.map(({ icon: Icon, title, text }) => (
                    <div key={title} className="bg-muted/40 ring-border rounded-lg p-3 text-left ring-1">
                        <Icon className="text-primary mb-1.5 size-4" />
                        <p className="text-sm font-medium">{title}</p>
                        <p className="text-muted-foreground text-xs">{text}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

/** Motivos frecuentes del descuento general (quedan guardados en la venta). "Otro" deja escribir uno. */
const DISCOUNT_REASONS = ['Redondeo', 'Cliente frecuente', 'Compra por equipo', 'Cortesía'];

/**
 * DESCUENTO GENERAL de la venta (el "descuento adicional" de una factura; permiso ventas.descontar). Se escribe el monto
 * en Bs; los botones de % son un atajo opcional. Tope: limit % del subtotal. El servidor lo vuelve a revisar al cobrar
 * (permiso, tope y motivo).
 */
function GeneralDiscountDialog({
    base,
    current,
    limit,
    onApply,
    onReset,
    onClose,
}: {
    /** Subtotal de la venta: los productos del carrito */
    base: number;
    current: GeneralDiscount | null;
    limit: number;
    onApply: (discount: GeneralDiscount) => void;
    onReset: () => void;
    onClose: () => void;
}) {
    const maxAmount = round((base * limit) / 100);
    const [value, setValue] = useState(current ? String(current.amount) : '');
    const [reason, setReason] = useState(current?.reason ?? '');
    const [otherReason, setOtherReason] = useState(!!current && !DISCOUNT_REASONS.includes(current.reason));

    const amount = round(Math.max(0, Number(value) || 0));
    const percent = base > 0 ? (amount / base) * 100 : 0;
    const overLimit = amount > maxAmount;
    const canApply = amount > 0 && !overLimit && reason.trim() !== '';
    const apply = () => {
        if (canApply) onApply({ amount, reason: reason.trim() });
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className="max-w-md gap-0 p-0"
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
                        e.preventDefault();
                        apply();
                    }
                }}
            >
                <div className="flex items-center gap-3 border-b px-5 py-4 pr-12">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                        <BadgePercent className="size-5" />
                    </span>
                    <div className="min-w-0">
                        <DialogTitle className="text-base">Descuento a la venta</DialogTitle>
                        <DialogDescription className="text-xs">Sobre el subtotal de {money(base)} .</DialogDescription>
                    </div>
                </div>

                <div className="grid gap-4 px-5 py-4">
                    {/* Cuánto: el monto en Bs; los % son un atajo */}
                    <div className="grid gap-2">
                        <label htmlFor="general-discount" className="text-sm font-medium">
                            Descuento en Bs
                        </label>
                        <div className="relative">
                            <Input
                                id="general-discount"
                                type="number"
                                min={0}
                                step="0.01"
                                inputMode="decimal"
                                autoFocus
                                placeholder="0.00"
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                onFocus={(e) => e.target.select()}
                                className={cn(
                                    'num h-control pr-20 text-right text-lg font-semibold',
                                    overLimit && 'border-red-400 focus-visible:ring-red-300',
                                )}
                            />
                            <span className="num text-muted-foreground pointer-events-none absolute top-1/2 right-9 -translate-y-1/2 text-xs">
                                = {round(percent)}%
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-muted-foreground text-xs">o elige:</span>
                            {[5, 10, 15, 20]
                                .filter((p) => p <= limit)
                                .map((p) => {
                                    const quickAmount = round((base * p) / 100);
                                    return (
                                        <QuickAmount
                                            key={p}
                                            label={`${p}%`}
                                            onClick={() => setValue(String(quickAmount))}
                                            highlight={amount > 0 && amount === quickAmount}
                                        />
                                    );
                                })}
                        </div>
                        {overLimit && (
                            <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                                <TriangleAlert className="size-3.5" /> El descuento máximo es {money(maxAmount)} ({limit}%).
                            </p>
                        )}
                    </div>

                    {/* Por qué */}
                    <div className="grid gap-2">
                        <span className="text-sm font-medium">Motivo</span>
                        <div className="flex flex-wrap gap-1.5">
                            {[...DISCOUNT_REASONS, 'Otro…'].map((r) => {
                                const isOther = r === 'Otro…';
                                const selected = isOther ? otherReason : !otherReason && reason === r;
                                return (
                                    <button
                                        key={r}
                                        type="button"
                                        onClick={() => {
                                            setOtherReason(isOther);
                                            setReason(isOther ? '' : r);
                                        }}
                                        className={cn(
                                            'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                                            selected
                                                ? 'border-primary bg-primary text-primary-foreground'
                                                : 'text-muted-foreground hover:border-primary/40 hover:bg-primary/5',
                                        )}
                                    >
                                        {r}
                                    </button>
                                );
                            })}
                        </div>
                        {otherReason && (
                            <Input
                                value={reason}
                                maxLength={100}
                                autoFocus
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Escribe el motivo"
                            />
                        )}
                    </div>

                    {/* Así queda */}
                    <dl className="bg-muted/40 grid gap-1 rounded-xl border p-3 text-sm">
                        <div className="flex justify-between">
                            <dt className="text-muted-foreground">Subtotal</dt>
                            <dd className="num">{money(base)}</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-muted-foreground">Descuento {amount > 0 && `(${round(percent)}%)`}</dt>
                            <dd className={cn('num', amount > 0 ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground')}>
                                {money(Math.min(amount, base))}
                            </dd>
                        </div>
                        <div className="mt-0.5 flex justify-between border-t pt-1.5">
                            <dt className="font-semibold">Total</dt>
                            <dd className="num text-base font-bold">{money(Math.max(0, base - amount))}</dd>
                        </div>
                    </dl>
                </div>

                <div className="bg-muted/40 flex items-center justify-between gap-2 border-t px-5 py-3">
                    {current ? (
                        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={onReset}>
                            <Undo2 /> Quitar descuento
                        </Button>
                    ) : (
                        <span />
                    )}
                    <div className="flex gap-2">
                        <Button type="button" variant="ghost" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="button" className="btn-brand" disabled={!canApply} onClick={apply}>
                            Aplicar
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** Las 3 formas de cobrar como pestañas: Efectivo, QR y Mixto (QR + efectivo). Los nombres salen de config/tienda.php. */
function PayModePicker({ value, labels, onChange }: { value: PayMode; labels: Record<string, string>; onChange: (value: PayMode) => void }) {
    const modes: { key: PayMode; label: string; icons: LucideIcon[] }[] = [
        { key: 'efectivo', label: labels.efectivo ?? 'Efectivo', icons: [Banknote] },
        { key: 'qr', label: labels.qr ?? 'QR', icons: [QrCode] },
        { key: 'mixto', label: 'Mixto', icons: [QrCode, Banknote] },
    ];

    return (
        <div role="radiogroup" aria-label="Forma de pago" className="bg-muted/60 grid grid-cols-3 gap-1 rounded-lg p-1">
            {modes.map(({ key, label, icons }) => {
                const selected = key === value;
                return (
                    <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onChange(key)}
                        className={cn(
                            'flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-all duration-150',
                            selected ? 'bg-card text-primary shadow-sm ring-1 ring-black/5' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <span className="flex -space-x-0.5">
                            {icons.map((Icon, i) => (
                                <Icon key={i} className="size-3.5" />
                            ))}
                        </span>
                        {label}
                    </button>
                );
            })}
        </div>
    );
}

/** Monto en Bs en una fila: nombre a la izquierda, campo a la derecha. */
function MoneyField({
    label,
    value,
    onChange,
    inputRef,
    invalid,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    inputRef?: React.Ref<HTMLInputElement>;
    invalid?: boolean;
}) {
    return (
        <label className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground text-sm">{label}</span>
            <span className="relative w-36">
                <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs">Bs</span>
                <Input
                    ref={inputRef}
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    placeholder="0.00"
                    aria-label={label}
                    aria-invalid={invalid}
                    className={cn('num h-control pl-8 text-right font-semibold', invalid && 'border-red-400 focus-visible:ring-red-300')}
                />
            </span>
        </label>
    );
}

function QuickAmount({ label, onClick, highlight }: { label: string; onClick: () => void; highlight?: boolean }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'num rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 transition-colors active:scale-95',
                highlight ? 'bg-primary/10 text-primary ring-primary/20 hover:bg-primary/15' : 'bg-card ring-border hover:bg-muted',
            )}
        >
            {label}
        </button>
    );
}
