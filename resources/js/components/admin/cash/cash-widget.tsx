/**
 * BOTÓN "MI CAJA": círculo con la billetera (el mismo ícono de "Mi caja" en el menú) en la barra superior,
 * justo antes del usuario (admin-header.tsx). Solo el ícono, sin montos a la vista.
 * Nunca tapa la página y siempre está a la vista. Aparece para quien puede operar caja (permiso caja.operar).
 *   - Con turno abierto: círculo azul del tema que titila (un halo se enciende y apaga) y punto verde.
 *     Al pasar el mouse muestra debajo una tarjeta con las ventas y el tiempo del turno. Cuando el dinero
 *     cambia (una venta, un gasto…) destella y baja un aviso "+ Bs 25,00".
 *     Al tocarlo abre un panel compacto con el dinero del turno: total disponible (efectivo + QR), cuánto entró y
 *     salió de cada uno, el detalle por forma de pago y botones para registrar un gasto o un ingreso ahí mismo.
 *   - Sin turno abierto: círculo gris punteado cuya billetera titila suave, para recordar abrir la caja.
 *     El panel solo invita a abrir la caja.
 *   - Alt + C abre y cierra el panel desde cualquier pantalla.
 *
 * Los datos llegan en TODAS las páginas como el prop compartido "cash" (HandleInertiaRequests::openCash),
 * así que se actualizan solos después de cada venta o movimiento.
 * Si la tienda oculta el efectivo esperado (config/tienda.php → show_expected_cash = false), no se muestra
 * el total: el cierre sigue siendo ciego (el aviso cuenta ventas en lugar de dinero).
 * No aparece en "Mi caja" (ahí ya está todo).
 * Animaciones: clases cash-* en resources/css/app.css (respetan "reducir movimiento" del sistema).
 */
import { MovementDialog, movementStyle } from '@/components/admin/cash/movement-dialog';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useCan } from '@/hooks/use-can';
import { formatDate, money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type SharedData } from '@/types';
import { type OpenCash } from '@/types/admin/store';
import { Link, usePage } from '@inertiajs/react';
import {
    ArrowDownLeft,
    ArrowRight,
    ArrowUpRight,
    Banknote,
    ChevronRight,
    Clock,
    EyeOff,
    LockOpen,
    PiggyBank,
    QrCode,
    Receipt,
    ShoppingCart,
    TrendingUp,
    Wallet,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

/*
 * Cada página del panel vuelve a dibujar el botón. Estas variables viven mientras la pestaña esté abierta,
 * así el botón recuerda el último monto que mostró (para animar el cambio) y entra con efecto solo la primera vez.
 */
let lastSeen: { session: number; value: number } | null = null;
let hasAppeared = false;

export function CashWidget() {
    const { cash } = usePage<SharedData>().props;
    const can = useCan();
    const [open, setOpen] = useState(false);
    const now = useNow(30_000);
    const visible = can('caja.operar') && !route().current('admin.cash.index');

    // Lo que muestra la isla: el efectivo en caja, o la cantidad de ventas si la tienda oculta el efectivo
    const showsMoney = cash?.summary.expected !== null && cash?.summary.expected !== undefined;
    const tracked = cash ? (cash.summary.expected ?? cash.summary.sales_count) : 0;
    const sessionId = cash?.id ?? null;

    const [entering] = useState(() => !hasAppeared);
    const [delta, setDelta] = useState<{ amount: number; key: number } | null>(() =>
        sessionId !== null && lastSeen?.session === sessionId && lastSeen.value !== tracked ? { amount: tracked - lastSeen.value, key: 0 } : null,
    );

    // Recordar el monto mostrado; si cambia sin cambiar de página, también se avisa
    useEffect(() => {
        hasAppeared = true;
        if (sessionId === null) {
            lastSeen = null;
            return;
        }
        if (lastSeen?.session === sessionId && lastSeen.value !== tracked) {
            setDelta({ amount: tracked - lastSeen.value, key: Date.now() });
        }
        lastSeen = { session: sessionId, value: tracked };
    }, [sessionId, tracked]);

    // El aviso "+ Bs 25,00" se recoge solo cuando termina su animación
    useEffect(() => {
        if (!delta) return;
        const timer = setTimeout(() => setDelta(null), 3400);
        return () => clearTimeout(timer);
    }, [delta]);

    // Alt + C: abrir / cerrar el panel
    useEffect(() => {
        if (!visible) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.altKey && e.code === 'KeyC') {
                e.preventDefault();
                setOpen((o) => !o);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [visible]);

    if (!visible) {
        return null;
    }

    const salesCount = cash?.summary.sales_count ?? 0;
    const changed = delta !== null && delta.amount !== 0;

    return (
        <>
            {/* group/cash: al pasar el mouse por la isla aparece su tarjeta de resumen (debajo, sin mover la barra) */}
            <span className={cn('group/cash relative flex', entering && 'animate-in fade-in zoom-in-75 duration-700')}>
                {cash ? (
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        aria-label="Ver el dinero de mi caja (Alt + C)"
                        className={cn(
                            'cash-island cash-fab-sheen cash-brand relative flex size-8 items-center justify-center overflow-hidden rounded-full',
                            changed ? (delta.amount > 0 ? 'cash-island-flash' : 'cash-island-flash-out') : 'cash-blink',
                        )}
                    >
                        <Wallet className="cash-fab-icon size-[18px]" />
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        aria-label="Mi caja: cerrada (Alt + C)"
                        className="cash-island cash-blink-soft bg-muted/60 text-muted-foreground hover:border-primary/40 hover:bg-background hover:text-primary relative flex size-8 items-center justify-center rounded-full border border-dashed transition-colors"
                    >
                        <Wallet className="cash-fab-icon size-[18px]" />
                    </button>
                )}

                {/* Punto de estado: verde que late = turno abierto · gris = caja cerrada */}
                {cash ? (
                    <span className="pointer-events-none absolute -top-0.5 -right-0.5 flex size-2.5">
                        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                        <span className="border-background relative inline-flex size-2.5 rounded-full border-2 bg-emerald-500" />
                    </span>
                ) : (
                    <span className="border-background bg-muted-foreground/40 pointer-events-none absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2" />
                )}

                {/* Aviso que baja debajo de la isla cuando cambia el dinero: "+ Bs 25,00" / "+1 venta" */}
                {changed && (
                    <span
                        key={delta.key}
                        className={cn(
                            'cash-delta num pointer-events-none absolute top-full left-1/2 z-10 mt-2 rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap text-white shadow-lg',
                            delta.amount > 0 ? 'bg-emerald-500 shadow-emerald-500/30' : 'bg-amber-500 shadow-amber-500/30',
                        )}
                    >
                        {delta.amount > 0 ? '+' : '−'}{' '}
                        {showsMoney
                            ? money(Math.abs(delta.amount))
                            : `${Math.abs(delta.amount)} ${Math.abs(delta.amount) === 1 ? 'venta' : 'ventas'}`}
                    </span>
                )}

                {/* Tarjeta de resumen al pasar el mouse (no se muestra mientras baja el aviso de dinero) */}
                {!changed && (
                    <span className="bg-popover text-popover-foreground pointer-events-none invisible absolute top-full right-0 z-10 mt-2 w-60 translate-y-1 rounded-xl border p-3 text-xs opacity-0 shadow-lg transition-all duration-200 group-hover/cash:visible group-hover/cash:translate-y-0 group-hover/cash:opacity-100">
                        {cash ? (
                            <span className="grid gap-2">
                                <span className="flex items-center justify-between font-semibold">
                                    <span className="truncate">{cash.register}</span>
                                    <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                                        <span className="size-1.5 rounded-full bg-emerald-500" /> Abierta
                                    </span>
                                </span>
                                <span className="text-muted-foreground flex items-center gap-2">
                                    <Receipt className="size-3.5 shrink-0" />
                                    {salesCount} {salesCount === 1 ? 'venta' : 'ventas'} · {money(cash.summary.sales_total)}
                                </span>
                                <span className="text-muted-foreground flex items-center gap-2">
                                    <Clock className="size-3.5 shrink-0" />
                                    Desde las {formatDate(cash.opened_at, { timeStyle: 'short' })} · {elapsed(cash.opened_at, now)}
                                </span>
                                <span className="text-primary flex items-center gap-1 border-t pt-2 font-medium">
                                    Clic para ver el detalle <ChevronRight className="size-3.5" />
                                    <span className="text-muted-foreground ml-auto font-normal">Alt + C</span>
                                </span>
                            </span>
                        ) : (
                            <span className="grid gap-2">
                                <span className="font-semibold">Tu caja está cerrada</span>
                                <span className="text-muted-foreground">Ábrela para empezar a vender y ver aquí el dinero de tu turno.</span>
                                <span className="text-primary flex items-center gap-1 border-t pt-2 font-medium">
                                    Abrir caja <ArrowRight className="size-3.5" />
                                    <span className="text-muted-foreground ml-auto font-normal">Alt + C</span>
                                </span>
                            </span>
                        )}
                    </span>
                )}
            </span>

            <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent className="flex flex-col gap-0 p-0 sm:max-w-md">
                    {cash ? <OpenCashDetail cash={cash} canSell={can('ventas.crear') && !route().current('admin.pos')} /> : <ClosedCash />}
                </SheetContent>
            </Sheet>
        </>
    );
}

/* ───────────────────────── PANEL: CAJA CERRADA ───────────────────────── */

function ClosedCash() {
    const steps = ['Elige tu caja', 'Cuenta el fondo inicial', '¡Listo para vender!'];

    return (
        <>
            <SheetHeader className="p-5 pr-12">
                <SheetTitle>Mi caja</SheetTitle>
                <SheetDescription className="flex items-center gap-2">
                    <span className="bg-muted-foreground/50 size-2 shrink-0 rounded-full" />
                    Sin turno abierto
                </SheetDescription>
            </SheetHeader>

            <div className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
                {/* Billetera con anillos que laten */}
                <div className="relative flex size-28 items-center justify-center">
                    <span className="cash-ring border-primary/30 absolute inset-0 rounded-full border-2" />
                    <span className="cash-ring border-primary/20 absolute inset-0 rounded-full border-2" style={{ animationDelay: '1.4s' }} />
                    <span className="cash-brand animate-in zoom-in-50 fade-in relative flex size-20 items-center justify-center rounded-full duration-500">
                        <Wallet className="size-9" />
                    </span>
                </div>

                <div {...reveal(1)}>
                    <h3 className="font-display text-lg font-bold">Tu caja está cerrada</h3>
                    <p className="text-muted-foreground mt-1 text-sm">Ábrela para empezar a vender y ver aquí, en vivo, el dinero de tu turno.</p>
                </div>

                <ol className="grid w-full max-w-xs gap-2 text-left">
                    {steps.map((step, i) => (
                        <li key={step} {...reveal(i + 2, 'bg-muted/50 flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm')}>
                            <span className="bg-primary/10 text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                                {i + 1}
                            </span>
                            {step}
                        </li>
                    ))}
                </ol>
            </div>

            <div className="bg-muted/40 mt-auto grid gap-2 border-t p-4">
                <Button asChild className="btn-brand w-full">
                    <Link href={route('admin.cash.index')}>
                        <LockOpen /> Abrir caja
                    </Link>
                </Button>
                <ShortcutHint />
            </div>
        </>
    );
}

/* ───────────────────────── PANEL: CAJA ABIERTA ───────────────────────── */

type MoneyTab = 'efectivo' | 'qr';

interface DetailLine {
    label: string;
    value: number;
    sign: '+' | '−';
    color: string;
}

function OpenCashDetail({ cash, canSell }: { cash: OpenCash; canSell: boolean }) {
    const { summary } = cash;
    const now = useNow(30_000);
    const showsMoney = summary.expected !== null;
    const [tab, setTab] = useState<MoneyTab>('efectivo');
    const [movement, setMovement] = useState<string | null>(null);

    // Lo que hay: efectivo en caja (si no está oculto) + QR
    const cashAvailable = summary.expected ?? 0;
    const qr = summary.qr_balance;
    const total = cashAvailable + qr;
    const hero = useCountUp(showsMoney ? total : summary.sales_total, 0);

    // Entró y salió en el turno, por forma de pago (el fondo inicial va aparte: no es una entrada del turno)
    const cashIn = summary.cash_sales + summary.income;
    const cashOut = summary.expense;
    const qrSales = summary.by_method.qr ?? 0;
    const qrIn = qrSales + summary.qr_income;

    const tabs: { key: MoneyTab; label: string; icon: LucideIcon }[] = [
        { key: 'efectivo', label: 'Efectivo', icon: Banknote },
        { key: 'qr', label: 'QR', icon: QrCode },
    ];

    const details: Record<MoneyTab, DetailLine[]> = {
        efectivo: [
            { label: 'Fondo inicial', value: summary.opening, sign: '+', color: 'bg-slate-400' },
            { label: 'Ventas en efectivo', value: summary.cash_sales, sign: '+', color: 'bg-emerald-500' },
            { label: 'Ingresos en efectivo', value: summary.income, sign: '+', color: 'bg-sky-500' },
            { label: 'Gastos en efectivo', value: summary.expense, sign: '−', color: 'bg-red-500' },
        ],
        qr: [
            { label: 'Ventas por QR', value: qrSales, sign: '+', color: 'bg-violet-500' },
            { label: 'Ingresos por QR', value: summary.qr_income, sign: '+', color: 'bg-sky-500' },
            { label: 'Gastos por QR', value: summary.qr_expense, sign: '−', color: 'bg-red-500' },
        ],
    };
    const tabTotal: Record<MoneyTab, { label: string; value: number | null; tone: string }> = {
        efectivo: { label: 'Efectivo en caja', value: summary.expected, tone: 'text-emerald-600 dark:text-emerald-400' },
        qr: { label: 'Saldo por QR', value: qr, tone: 'text-violet-600 dark:text-violet-400' },
    };

    const stats: { icon: LucideIcon; label: string; value: string; tone: string }[] = [
        { icon: Receipt, label: 'Ventas', value: String(summary.sales_count), tone: 'text-primary' },
        { icon: Banknote, label: 'Total vendido', value: money(summary.sales_total), tone: 'text-emerald-600' },
        {
            icon: TrendingUp,
            label: 'Promedio',
            value: money(summary.sales_count ? summary.sales_total / summary.sales_count : 0),
            tone: 'text-amber-600',
        },
    ];

    const ledgerGrid = 'grid-cols-[1fr_repeat(3,5rem)]';

    return (
        <>
            <SheetHeader className="p-5 pr-12 pb-4">
                <SheetTitle>Mi caja</SheetTitle>
                <SheetDescription>
                    {cash.register} · {cash.branch}
                </SheetDescription>
            </SheetHeader>

            {/* auto-rows-max: con poco alto, las tarjetas no se aplastan (el panel hace scroll) */}
            <div className="grid auto-rows-max content-start gap-4 overflow-y-auto px-5 pb-5">
                {/* Tarjeta principal (compacta): total disponible y su reparto efectivo / QR */}
                <div className="cash-brand animate-in fade-in zoom-in-95 relative overflow-hidden rounded-2xl px-4 py-3.5 duration-500">
                    <span aria-hidden className="absolute -top-10 -right-8 size-28 rounded-full bg-white/10 blur-sm" />
                    <Wallet aria-hidden className="absolute right-3 bottom-8 size-12 -rotate-12 text-white/10" />

                    <div className="relative grid gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-white/80">{showsMoney ? 'Total disponible' : 'Total vendido en el turno'}</p>
                            <span
                                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium ring-1 ring-white/20"
                                title={`Abierta desde las ${formatDate(cash.opened_at, { timeStyle: 'short' })}`}
                            >
                                <span className="relative flex size-1.5">
                                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                                    <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
                                </span>
                                {formatDate(cash.opened_at, { timeStyle: 'short' })}
                                <span className="text-white/60">·</span>
                                <Clock className="size-3" /> {elapsed(cash.opened_at, now)}
                            </span>
                        </div>
                        <p className="num font-display -mt-1 text-3xl font-bold tracking-tight">{money(hero)}</p>

                        {/* Reparto: efectivo y QR en una línea, con la barra al pie */}
                        <div className="overflow-hidden rounded-lg bg-white/10 ring-1 ring-white/15">
                            <div className="grid grid-cols-2 divide-x divide-white/15 text-xs">
                                <HeroSplit icon={Banknote} dot="bg-emerald-300" label="Efectivo" value={showsMoney ? money(cashAvailable) : null} />
                                <HeroSplit icon={QrCode} dot="bg-violet-300" label="QR" value={money(qr)} />
                            </div>
                            {showsMoney && total > 0 && (
                                <div className="cash-bar flex h-1 gap-px">
                                    <span className="h-full bg-emerald-300" style={{ width: `${(cashAvailable / total) * 100}%` }} />
                                    <span className="h-full bg-violet-300" style={{ width: `${(qr / total) * 100}%` }} />
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Registrar sin salir de la página: gasto o ingreso (en efectivo o por QR) */}
                <div {...reveal(1, 'grid grid-cols-2 gap-2')}>
                    {(['egreso', 'ingreso'] as const).map((type) => {
                        const style = movementStyle[type];
                        return (
                            <button
                                key={type}
                                type="button"
                                onClick={() => setMovement(type)}
                                className="surface group/mov hover:border-primary/40 flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-all hover:shadow-sm"
                            >
                                <span
                                    className={cn(
                                        'flex size-5 items-center justify-center rounded-full transition-transform group-hover/mov:scale-110',
                                        style.tone,
                                    )}
                                >
                                    <style.icon className="size-3" />
                                </span>
                                {movementLabels[type]}
                            </button>
                        );
                    })}
                </div>

                {/* Indicadores rápidos, en una franja */}
                <div {...reveal(2, 'surface grid grid-cols-3 divide-x rounded-xl py-2 text-center')}>
                    {stats.map((stat) => (
                        <div key={stat.label} className="min-w-0 px-2">
                            <p className="text-muted-foreground flex items-center justify-center gap-1 text-[11px]">
                                <stat.icon className={cn('size-3', stat.tone)} /> {stat.label}
                            </p>
                            <p className="num truncate text-sm font-bold">{stat.value}</p>
                        </div>
                    ))}
                </div>

                {/* Entró / salió / queda: efectivo, QR y total */}
                <section {...reveal(3, 'grid gap-3')}>
                    <SectionTitle>Entradas y salidas del turno</SectionTitle>
                    <div className="surface overflow-hidden rounded-xl text-sm">
                        <div
                            className={cn(
                                'text-muted-foreground bg-muted/50 grid items-center gap-1.5 px-3 py-2 font-semibold',
                                ledgerGrid,
                                'text-[11px]',
                            )}
                        >
                            <span />
                            <span className="flex items-center justify-end gap-1">
                                <Banknote className="size-3.5 text-emerald-600" /> Efectivo
                            </span>
                            <span className="flex items-center justify-end gap-1">
                                <QrCode className="size-3.5 text-violet-600" /> QR
                            </span>
                            <span className="text-right">Total</span>
                        </div>
                        <LedgerRow grid={ledgerGrid} label="Fondo inicial" icon={PiggyBank} tone="text-slate-500" cash={summary.opening} />
                        <LedgerRow grid={ledgerGrid} label="Entró" icon={ArrowDownLeft} tone="text-emerald-600" sign="+" cash={cashIn} qr={qrIn} />
                        <LedgerRow
                            grid={ledgerGrid}
                            label="Salió"
                            icon={ArrowUpRight}
                            tone="text-red-600"
                            sign="−"
                            cash={cashOut}
                            qr={summary.qr_expense}
                        />
                        <div className={cn('grid items-center gap-1.5 border-t px-3 py-2.5 font-semibold', ledgerGrid)}>
                            <span className="flex items-center gap-2">
                                <Wallet className="text-primary size-4 shrink-0" /> Disponible
                            </span>
                            <span className="num text-right text-emerald-600 dark:text-emerald-400">
                                {showsMoney ? money(cashAvailable, false) : <HiddenAmount />}
                            </span>
                            <span className="num text-right text-violet-600 dark:text-violet-400">{money(qr, false)}</span>
                            <span className="num text-right">{showsMoney ? money(total, false) : <HiddenAmount />}</span>
                        </div>
                    </div>
                </section>

                {/* Detalle de cada forma de pago */}
                <section {...reveal(4, 'grid gap-3 border-t pt-4')}>
                    <div className="flex items-center justify-between gap-3">
                        <SectionTitle>Detalle</SectionTitle>
                        <div role="tablist" className="bg-muted inline-flex rounded-lg p-0.5 text-xs font-medium">
                            {tabs.map(({ key, label, icon: Icon }) => (
                                <button
                                    key={key}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === key}
                                    onClick={() => setTab(key)}
                                    className={cn(
                                        'flex items-center gap-1.5 rounded-md px-3 py-1 transition-all',
                                        tab === key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <Icon className="size-3.5" /> {label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <ul key={tab} className="animate-in fade-in slide-in-from-bottom-1 grid gap-0.5 text-sm duration-300">
                        {details[tab].map((line) => (
                            <li key={line.label} className="hover:bg-muted/60 flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors">
                                <span className={cn('size-2.5 shrink-0 rounded-full', line.color)} />
                                <span className="text-muted-foreground flex-1">{line.label}</span>
                                <span className={cn('num font-medium', line.value === 0 && 'text-muted-foreground/60')}>
                                    {line.sign} {money(line.value, false)}
                                </span>
                            </li>
                        ))}
                        <li className="mt-1 flex items-center justify-between border-t px-2 pt-2.5 font-semibold">
                            <span>{tabTotal[tab].label}</span>
                            {tabTotal[tab].value === null ? (
                                <HiddenAmount />
                            ) : (
                                <span className={cn('num', tabTotal[tab].tone)}>{money(tabTotal[tab].value)}</span>
                            )}
                        </li>
                    </ul>
                    {tab !== 'efectivo' && (
                        <p className="text-muted-foreground px-2 text-xs">No entra al efectivo que se cuenta al cerrar la caja.</p>
                    )}
                </section>
            </div>

            <div className="bg-muted/40 mt-auto grid gap-2 border-t p-4">
                <div className="flex gap-2">
                    <Button asChild variant="outline" className="flex-1">
                        <Link href={route('admin.cash.index')}>
                            <Wallet /> Ver mi caja
                        </Link>
                    </Button>
                    {canSell && (
                        <Button asChild className="btn-brand flex-1">
                            <Link href={route('admin.pos')}>
                                <ShoppingCart /> Ir a vender
                            </Link>
                        </Button>
                    )}
                </div>
                <ShortcutHint />
            </div>

            <MovementDialog
                type={movement}
                movementTypes={cash.movement_types}
                movementMethods={cash.movement_methods}
                qrBalance={summary.qr_balance}
                onClose={() => setMovement(null)}
            />
        </>
    );
}

/** Nombre corto de cada botón para registrar un movimiento. */
const movementLabels: Record<'egreso' | 'ingreso', string> = { egreso: 'Gasto', ingreso: 'Ingreso' };

/** Parte del reparto de la tarjeta principal (efectivo o QR). value = null: oculto por el cierre ciego. */
function HeroSplit({ icon: Icon, dot, label, value }: { icon: LucideIcon; dot: string; label: string; value: string | null }) {
    return (
        <div className="flex min-w-0 items-center gap-1.5 px-3 py-2">
            <span className={cn('size-1.5 shrink-0 rounded-full', dot)} />
            <Icon className="size-3.5 shrink-0 text-white/75" />
            <span className="text-white/75">{label}</span>
            <span className="num ml-auto truncate font-bold">{value ?? '••••'}</span>
        </div>
    );
}

/** Fila de la tabla "Entradas y salidas". qr = null: no aplica (—). */
function LedgerRow({
    grid,
    label,
    icon: Icon,
    tone,
    sign = '',
    cash,
    qr = null,
}: {
    grid: string;
    label: string;
    icon: LucideIcon;
    tone: string;
    sign?: string;
    cash: number;
    qr?: number | null;
}) {
    const cell = (value: number | null) =>
        value === null ? (
            <span className="text-muted-foreground/50 text-right">—</span>
        ) : (
            <span className={cn('num text-right whitespace-nowrap', value === 0 && 'text-muted-foreground/60')}>
                {sign} {money(value, false)}
            </span>
        );

    return (
        <div className={cn('hover:bg-muted/40 grid items-center gap-1.5 px-3 py-2 transition-colors', grid)}>
            <span className="flex items-center gap-2 whitespace-nowrap">
                <Icon className={cn('size-4 shrink-0', tone)} /> {label}
            </span>
            {cell(cash)}
            {cell(qr)}
            {cell(cash + (qr ?? 0))}
        </div>
    );
}

/** Monto que no se muestra por el cierre ciego. */
function HiddenAmount() {
    return (
        <span className="text-muted-foreground inline-flex items-center justify-end gap-1 text-xs font-normal">
            <EyeOff className="size-3.5" /> oculto
        </span>
    );
}

/* ───────────────────────── PIEZAS ───────────────────────── */

function SectionTitle({ children }: { children: React.ReactNode }) {
    return <h3 className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">{children}</h3>;
}

function ShortcutHint() {
    return (
        <p className="text-muted-foreground text-center text-[11px]">
            <kbd className="bg-background rounded border px-1.5 py-0.5 font-sans text-[10px] font-semibold">Alt</kbd> +{' '}
            <kbd className="bg-background rounded border px-1.5 py-0.5 font-sans text-[10px] font-semibold">C</kbd> abre y cierra este panel
        </p>
    );
}

/** Entrada escalonada: cada bloque aparece un poco después del anterior. */
function reveal(order: number, className?: string): { className: string; style: CSSProperties } {
    return {
        className: cn('animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500', className),
        style: { animationDelay: `${100 + order * 70}ms` },
    };
}

/** Tiempo desde la apertura: "3 h 12 min" / "8 min". */
function elapsed(from: string, now: number): string {
    const minutes = Math.max(0, Math.floor((now - new Date(from).getTime()) / 60_000));
    const hours = Math.floor(minutes / 60);

    return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** Hora actual que se renueva cada `every` ms (para el tiempo del turno). */
function useNow(every: number): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), every);
        return () => clearInterval(timer);
    }, [every]);

    return now;
}

/** Número que cuenta suavemente desde `from` hasta `target` (salta directo con "reducir movimiento"). */
function useCountUp(target: number, from: number, duration = 900): number {
    const [value, setValue] = useState(from);
    const current = useRef(from);

    useEffect(() => {
        const start = current.current;
        if (start === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            current.current = target;
            setValue(target);
            return;
        }

        let frame = 0;
        const began = performance.now();
        const tick = (time: number) => {
            const progress = Math.min(1, (time - began) / duration);
            current.current = start + (target - start) * (1 - Math.pow(1 - progress, 3));
            setValue(current.current);
            if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);

        return () => cancelAnimationFrame(frame);
    }, [target, duration]);

    return value;
}
