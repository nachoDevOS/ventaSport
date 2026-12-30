/**
 * DIÁLOGO DE MOVIMIENTO DE CAJA: ingreso o egreso (gasto), en efectivo o por QR, siempre con motivo.
 * Se usa en "Mi caja" (pages/admin/cash/index.tsx) y en el panel de la barra superior (cash-widget.tsx).
 * Guarda en CashController::movement; los topes (efectivo de la caja, saldo por QR) los revisa CashService.
 */
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useForm } from '@inertiajs/react';
import { ArrowDownLeft, ArrowUpRight, Banknote, LoaderCircle, QrCode, type LucideIcon } from 'lucide-react';
import { FormEventHandler, useEffect } from 'react';

/** Ícono y color de cada tipo de movimiento de efectivo. */
export const movementStyle: Record<string, { icon: LucideIcon; tone: string; sign: string }> = {
    ingreso: { icon: ArrowDownLeft, tone: 'bg-emerald-500/10 text-emerald-600', sign: '+' },
    egreso: { icon: ArrowUpRight, tone: 'bg-red-500/10 text-red-600', sign: '−' },
};

export function MovementDialog({
    type,
    movementTypes,
    movementMethods,
    qrBalance,
    onClose,
}: {
    type: string | null;
    movementTypes: Record<string, string>;
    movementMethods: Record<string, string>;
    /** Saldo por QR del turno: se muestra al elegir un gasto por QR. */
    qrBalance: number;
    onClose: () => void;
}) {
    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({ type: '', method: 'efectivo', amount: '', reason: '' });
    // Para un gasto por QR se muestra cuánto hay por QR (el efectivo no: puede estar oculto por el cierre ciego)
    const qrAvailable = type === 'egreso' && data.method === 'qr' ? qrBalance : null;

    // Cada vez que se abre: formulario limpio con el tipo elegido (ingreso / egreso)
    useEffect(() => {
        if (!type) return;
        clearErrors();
        setData({ type, method: 'efectivo', amount: '', reason: '' });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [type]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.cash.movement'), {
            preserveScroll: true,
            onSuccess: () => {
                reset();
                onClose();
            },
        });
    };

    const style = type ? movementStyle[type] : null;

    return (
        <Dialog open={type !== null} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        {style && (
                            <div className={cn('mb-2 flex size-11 items-center justify-center rounded-xl', style.tone)}>
                                <style.icon className="size-5" />
                            </div>
                        )}
                        <DialogTitle>{type ? movementTypes[type] : ''}</DialogTitle>
                        <DialogDescription>
                            {type === 'egreso'
                                ? 'Un gasto del turno (ej: un flete). Elige si lo pagas con el efectivo de la caja o por QR.'
                                : 'Dinero que entra y no es una venta (ej: cambio).'}
                        </DialogDescription>
                    </DialogHeader>
                    {type && (
                        <div className="grid gap-2">
                            <Label>{type === 'egreso' ? '¿De dónde sale?' : '¿Cómo entra?'}</Label>
                            <div className="grid grid-cols-2 gap-2" role="radiogroup">
                                {Object.entries(movementMethods).map(([method, label]) => {
                                    const Icon = method === 'qr' ? QrCode : Banknote;
                                    const active = data.method === method;
                                    return (
                                        <button
                                            key={method}
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            onClick={() => setData('method', method)}
                                            className={cn(
                                                'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
                                                active ? 'border-primary bg-primary/5 text-primary ring-primary/30 ring-2' : 'hover:bg-muted',
                                            )}
                                        >
                                            <Icon className="size-4" /> {label}
                                        </button>
                                    );
                                })}
                            </div>
                            <InputError message={errors.method} />
                        </div>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="amount">Monto</Label>
                        <Input
                            id="amount"
                            type="number"
                            min={0.01}
                            step="0.01"
                            className="num h-12 text-lg"
                            value={data.amount}
                            onChange={(e) => setData('amount', e.target.value)}
                            autoFocus
                        />
                        {qrAvailable !== null && <p className="text-muted-foreground text-xs">Disponible por QR en el turno: {money(qrAvailable)}</p>}
                        <InputError message={errors.amount} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="reason">Motivo</Label>
                        <Input id="reason" value={data.reason} onChange={(e) => setData('reason', e.target.value)} />
                        <InputError message={errors.reason ?? errors.type} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button type="submit" className="btn-brand" disabled={processing}>
                            {processing && <LoaderCircle className="size-4 animate-spin" />}
                            Registrar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
