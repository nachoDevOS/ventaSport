/**
 * Piezas "en vivo" del Dashboard.
 *   <LiveBadge updatedAt={fecha} /> → punto que late y hora de la última actualización
 *   <LiveSales sales={ventas} />    → últimas ventas: cada venta nueva entra arriba con un destello
 * Los datos llegan con usePoll (pages/admin/dashboard.tsx): cada 30 segundos, no al instante.
 */
import { money, relativeTime } from '@/lib/format';
import { type RecentSale } from '@/types/admin/dashboard';
import { Receipt } from 'lucide-react';

export function LiveBadge({ updatedAt }: { updatedAt: Date }) {
    return (
        <span className="text-muted-foreground inline-flex items-center gap-2 text-xs">
            <span aria-hidden="true" className="pub-live size-2 rounded-full bg-emerald-500" />
            En vivo · actualizado a las {updatedAt.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
        </span>
    );
}

export function LiveSales({ sales }: { sales: RecentSale[] }) {
    if (sales.length === 0) {
        return <p className="text-muted-foreground py-14 text-center text-sm">Todavía no hay ventas.</p>;
    }

    return (
        <ul className="divide-y">
            {sales.map((sale) => (
                <li key={sale.id} className="pub-new-sale flex items-center gap-3 px-5 py-2.5">
                    <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg">
                        <Receipt className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="num truncate text-sm font-medium">{sale.number}</p>
                        <p className="text-muted-foreground truncate text-xs">
                            {sale.branch}
                            {sale.seller && ` · ${sale.seller}`}
                        </p>
                    </div>
                    <div className="shrink-0 text-right">
                        <p className="num text-sm font-semibold">{money(sale.total)}</p>
                        <p className="text-muted-foreground text-xs">{relativeTime(sale.created_at)}</p>
                    </div>
                </li>
            ))}
        </ul>
    );
}
