/*
 * PÁGINA: Mi caja  (ruta /admin/cash)
 *
 * Sin turno abierto → elegir una caja libre y escribir el monto general con el que empieza.
 * Con turno abierto → resumen del turno, ingresos / egresos (en efectivo o por QR) y cierre:
 *   el cajero escribe cuánto efectivo hay en total (sin corte de billetes) y el sistema lo compara con lo esperado.
 * Cada cajero abre y cierra SU caja y rinde cuenta de su efectivo.
 * Datos y acciones: app/Http/Controllers/Admin/CashController.php
 */
import { AmountField } from '@/components/admin/cash/amount-field';
import { MovementDialog, movementStyle } from '@/components/admin/cash/movement-dialog';
import { PageHeader } from '@/components/admin/common/page-header';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { StatCard, StatGrid } from '@/components/admin/common/stat-card';
import { Panel, PanelHeader } from '@/components/admin/dashboard/panel';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCan } from '@/hooks/use-can';
import AdminLayout from '@/layouts/admin/admin-layout';
import { formatDate, money, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type SharedData } from '@/types';
import { type CashSession, type CashSummary } from '@/types/admin/store';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    ArrowDownLeft,
    Banknote,
    History,
    Inbox,
    LoaderCircle,
    Lock,
    LockOpen,
    PiggyBank,
    QrCode,
    Receipt,
    ShoppingCart,
    UserRound,
    Wallet,
} from 'lucide-react';
import { FormEventHandler, useState } from 'react';

interface Props {
    session: CashSession | null;
    summary: CashSummary | null;
    registers: { id: number; name: string; branch: { id: number; name: string } }[];
    /** Diferencia (Bs) desde la que el cierre pide observación y queda por aprobar. config/tienda.php */
    differenceLimit: number;
    movementTypes: Record<string, string>;
    movementMethods: Record<string, string>;
    paymentMethods: Record<string, string>;
    lastClosed: CashSession | null;
}

export default function CashIndex(props: Props) {
    return (
        <AdminLayout breadcrumbs={[{ title: 'Mi caja', href: route('admin.cash.index') }]}>
            <Head title="Mi caja" />
            <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-8">
                {props.session && props.summary ? (
                    <OpenSession {...props} session={props.session} summary={props.summary} />
                ) : (
                    <OpenForm {...props} />
                )}
            </div>
        </AdminLayout>
    );
}

/* ───────────────────────── ABRIR CAJA ───────────────────────── */

function OpenForm({ registers, lastClosed }: Props) {
    const can = useCan();
    const { auth } = usePage<SharedData>().props;
    const { data, setData, post, processing, errors } = useForm({
        cash_register_id: registers.length === 1 ? String(registers[0].id) : '',
        amount: '',
    });
    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.cash.open'));
    };

    return (
        <>
            <PageHeader
                icon={Wallet}
                title="Abrir caja"
                description="Escribe el efectivo con el que empiezas el turno. Al cerrar rendirás cuenta de este dinero."
                actions={
                    <Button asChild variant="outline" size="sm">
                        <Link href={route('admin.cash.sessions.index')}>
                            <History /> Historial de turnos
                        </Link>
                    </Button>
                }
            />

            <form onSubmit={submit}>
                <Panel className="mx-auto w-full max-w-2xl">
                    <section className="grid content-start gap-5 p-5 lg:p-6">
                        <h2 className="font-display text-base font-semibold">Datos de la caja</h2>

                        <div className="grid gap-2">
                            <Label>Caja</Label>
                            {registers.length === 0 ? (
                                <div className="text-muted-foreground flex items-start gap-3 rounded-lg border border-dashed p-4 text-sm">
                                    <Inbox className="mt-0.5 size-5 shrink-0" />
                                    <span>
                                        Todas las cajas de tu sucursal están en uso o no hay cajas creadas.{' '}
                                        {can('caja.editar') && (
                                            <Link href={route('admin.cash-registers.index')} className="text-primary font-medium hover:underline">
                                                Configurar cajas
                                            </Link>
                                        )}
                                    </span>
                                </div>
                            ) : (
                                <SimpleSelect
                                    options={registers.map((r) => ({ id: r.id, name: `${r.name} · ${r.branch.name}` }))}
                                    value={data.cash_register_id}
                                    onChange={(v) => setData('cash_register_id', v)}
                                    placeholder="Selecciona una caja"
                                    className="h-control"
                                />
                            )}
                            <InputError message={errors.cash_register_id} />
                        </div>

                        <div className="grid gap-2">
                            <Label>Cajero</Label>
                            <div className="bg-muted/50 h-control flex items-center gap-2 rounded-lg border px-3 text-sm">
                                <UserRound className="text-muted-foreground size-4" />
                                {auth.user.name}
                                <span className="text-muted-foreground ml-auto text-xs">rinde cuenta de esta caja</span>
                            </div>
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor="opening-amount">Monto de apertura</Label>
                            <AmountField
                                id="opening-amount"
                                value={data.amount}
                                onChange={(amount) => setData('amount', amount)}
                                hint="Total de efectivo para dar cambio. Si empiezas sin dinero, escribe 0."
                                error={errors.amount}
                                autoFocus
                            />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
                            {lastClosed ? (
                                <p className="text-muted-foreground text-xs">
                                    Último turno: {relativeTime(lastClosed.closed_at)}.{' '}
                                    <Link
                                        href={route('admin.cash.sessions.show', lastClosed.id)}
                                        className="text-foreground font-medium hover:underline"
                                    >
                                        Ver detalle
                                    </Link>
                                </p>
                            ) : (
                                <span />
                            )}
                            <Button
                                type="submit"
                                className="btn-brand"
                                disabled={processing || !data.cash_register_id || data.amount === '' || !can('caja.operar')}
                            >
                                {processing ? <LoaderCircle className="size-4 animate-spin" /> : <LockOpen />}
                                Abrir caja
                            </Button>
                        </div>
                    </section>
                </Panel>
            </form>
        </>
    );
}

/* ───────────────────────── TURNO ABIERTO ───────────────────────── */

function OpenSession({ session, summary, differenceLimit, movementTypes, movementMethods }: Props & { session: CashSession; summary: CashSummary }) {
    const can = useCan();
    const [movement, setMovement] = useState<string | null>(null);
    const [closing, setClosing] = useState(false);
    const qrSales = summary.by_method.qr ?? 0;
    const qrMoved = summary.qr_income > 0 || summary.qr_expense > 0;

    return (
        <>
            <PageHeader
                icon={Wallet}
                title={`${session.cash_register.name} · ${session.branch.name}`}
                description={
                    <span className="flex items-center gap-2">
                        <span className="relative flex size-2">
                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                        </span>
                        Turno abierto desde las {formatDate(session.opened_at, { timeStyle: 'short' })} ({relativeTime(session.opened_at)})
                    </span>
                }
                actions={
                    <>
                        {can('caja.operar') && (
                            <Button variant="outline" onClick={() => setClosing(true)}>
                                <Lock /> Cerrar caja
                            </Button>
                        )}
                        {can('ventas.crear') && (
                            <Button asChild className="btn-brand">
                                <Link href={route('admin.pos')}>
                                    <ShoppingCart /> Ir a vender
                                </Link>
                            </Button>
                        )}
                    </>
                }
            />

            <StatGrid>
                <StatCard
                    icon={Receipt}
                    tone="blue"
                    label="Ventas del turno"
                    value={summary.sales_count}
                    hint={`Total vendido ${money(summary.sales_total)}`}
                />
                <StatCard
                    icon={Banknote}
                    tone="green"
                    label="Cobrado en efectivo"
                    value={money(summary.cash_sales)}
                    hint={summary.expected === null ? 'Ventas en efectivo del turno' : `Efectivo en caja ${money(summary.expected)}`}
                />
                <StatCard
                    icon={QrCode}
                    tone="violet"
                    label="Cobrado por QR"
                    value={money(summary.qr_balance)}
                    hint={
                        qrMoved
                            ? `Ventas ${money(qrSales)}${summary.qr_income ? ` + ingresos ${money(summary.qr_income)}` : ''}${summary.qr_expense ? ` − gastos ${money(summary.qr_expense)}` : ''}`
                            : 'No entra al efectivo de la caja'
                    }
                />
                <StatCard icon={PiggyBank} tone="slate" label="Fondo inicial" value={money(summary.opening)} hint="Monto con el que se abrió" />
            </StatGrid>

            <Panel className="overflow-hidden">
                <PanelHeader
                    icon={ArrowDownLeft}
                    title="Movimientos de caja"
                    description="Entradas y salidas de dinero que no son ventas. Siempre con su motivo. Los de QR no cambian el efectivo."
                    aside={
                        can('caja.operar') && (
                            <div className="flex flex-wrap gap-2">
                                {(['ingreso', 'egreso'] as const).map((type) => {
                                    const style = movementStyle[type];
                                    return (
                                        <Button key={type} size="sm" variant="outline" onClick={() => setMovement(type)}>
                                            <style.icon /> {movementTypes[type]}
                                        </Button>
                                    );
                                })}
                            </div>
                        )
                    }
                />
                {session.movements?.length ? (
                    <ul className="divide-y">
                        {session.movements.map((m) => {
                            const style = movementStyle[m.type];
                            return (
                                <li key={m.id} className="flex items-center gap-4 px-5 py-3">
                                    <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', style.tone)}>
                                        <style.icon className="size-4" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium">{m.reason}</p>
                                        <p className="text-muted-foreground text-xs">
                                            {movementTypes[m.type]} · {movementMethods[m.method]} · {formatDate(m.created_at, { timeStyle: 'short' })}
                                        </p>
                                    </div>
                                    <span className={cn('num font-semibold', m.type === 'ingreso' ? 'text-emerald-600' : 'text-foreground')}>
                                        {style.sign} {money(m.amount)}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <div className="text-muted-foreground flex flex-col items-center gap-2 py-12 text-sm">
                        <Inbox className="size-6" />
                        Sin movimientos en este turno.
                    </div>
                )}
            </Panel>

            <MovementDialog
                type={movement}
                movementTypes={movementTypes}
                movementMethods={movementMethods}
                qrBalance={summary.qr_balance}
                onClose={() => setMovement(null)}
            />
            <CloseDialog open={closing} onClose={() => setClosing(false)} expected={summary.expected} differenceLimit={differenceLimit} />
        </>
    );
}

/** Cierre: un solo monto (el efectivo que hay). Si el cajero puede ver lo esperado, la diferencia sale al momento. */
function CloseDialog({
    open,
    onClose,
    expected,
    differenceLimit,
}: {
    open: boolean;
    onClose: () => void;
    /** Null = cierre ciego: no se muestra cuánto debería haber */
    expected: number | null;
    differenceLimit: number;
}) {
    const { data, setData, post, processing, errors } = useForm({ amount: '', note: '' });
    const difference = expected === null || data.amount === '' ? null : Math.round((Number(data.amount) - expected) * 100) / 100;
    const needsNote = difference !== null && Math.abs(difference) > differenceLimit;

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.cash.close'));
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="gap-0 p-0 sm:max-w-lg">
                <form onSubmit={submit}>
                    <DialogHeader className="border-b p-6">
                        <DialogTitle className="flex items-center gap-2">
                            <Lock className="size-5" /> Cerrar caja
                        </DialogTitle>
                        <DialogDescription>Escribe cuánto efectivo hay en total en tu caja. Lo cobrado por QR no se cuenta aquí.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-5 p-6">
                        {expected !== null && (
                            <div className="flex items-baseline justify-between text-sm">
                                <span className="text-muted-foreground">Efectivo esperado</span>
                                <span className="num font-semibold">{money(expected)}</span>
                            </div>
                        )}
                        <div className="grid gap-2">
                            <Label htmlFor="closing-amount">Monto de cierre</Label>
                            <AmountField
                                id="closing-amount"
                                value={data.amount}
                                onChange={(amount) => setData('amount', amount)}
                                error={errors.amount}
                                autoFocus
                            />
                        </div>
                        {difference !== null && (
                            <div
                                className={cn(
                                    'animate-in fade-in flex items-baseline justify-between rounded-lg px-3 py-2 duration-200',
                                    difference === 0 && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
                                    difference > 0 && 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
                                    difference < 0 && 'bg-red-500/10 text-red-600 dark:text-red-400',
                                )}
                            >
                                <span className="text-sm font-medium">
                                    {difference === 0 ? 'La caja cuadra' : difference > 0 ? 'Sobrante' : 'Faltante'}
                                </span>
                                <span className="num text-lg font-bold">{money(Math.abs(difference))}</span>
                            </div>
                        )}
                        <div className="grid gap-2">
                            <Label htmlFor="note">Observación</Label>
                            <Input
                                id="note"
                                value={data.note}
                                onChange={(e) => setData('note', e.target.value)}
                                placeholder={`Obligatoria si la diferencia pasa de ${money(differenceLimit)}`}
                            />
                            {needsNote && (
                                <p className="text-xs text-amber-700 dark:text-amber-400">
                                    La diferencia pasa de {money(differenceLimit)}: explica el motivo. El cierre quedará por aprobar.
                                </p>
                            )}
                            <InputError message={errors.note} />
                        </div>
                    </div>
                    <DialogFooter className="bg-muted/40 border-t p-4">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            className="btn-brand"
                            disabled={processing || data.amount === '' || (needsNote && data.note.trim() === '')}
                        >
                            {processing ? <LoaderCircle className="size-4 animate-spin" /> : <Lock />}
                            Cerrar caja
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
