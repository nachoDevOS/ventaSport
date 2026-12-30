/**
 * ESTADO DE UN DOCUMENTO (compra, venta, turno de caja) con su color.
 * Uso: <DocStatus status={sale.status} />
 */
import { cn } from '@/lib/utils';

const styles: Record<string, { label: string; dot: string }> = {
    registrada: { label: 'Registrada', dot: 'bg-emerald-500' },
    disponible: { label: 'Disponible', dot: 'bg-emerald-500' },
    aperturada: { label: 'Aperturada', dot: 'bg-blue-500' },
    desactivada: { label: 'Desactivada', dot: 'bg-slate-400' },
    completada: { label: 'Completada', dot: 'bg-emerald-500' },
    cerrada: { label: 'Cerrada', dot: 'bg-zinc-400' },
    abierta: { label: 'Abierta', dot: 'bg-sky-500' },
    pendiente: { label: 'Pendiente de revisión', dot: 'bg-amber-500' },
    anulada: { label: 'Anulada', dot: 'bg-red-500' },
};

export function DocStatus({ status, className }: { status: string; className?: string }) {
    const style = styles[status] ?? { label: status, dot: 'bg-zinc-400' };

    return (
        <span className={cn('inline-flex items-center gap-2 text-sm whitespace-nowrap', status === 'anulada' && 'text-muted-foreground', className)}>
            <span className={cn('size-1.5 rounded-full', style.dot)} />
            {style.label}
        </span>
    );
}

/** Opciones para el filtro de estado de cada lista. */
export function statusOptions(statuses: string[]) {
    return statuses.map((status) => ({ id: status, name: styles[status]?.label ?? status }));
}
