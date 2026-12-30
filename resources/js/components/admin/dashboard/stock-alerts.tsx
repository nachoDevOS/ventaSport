/**
 * Pieza del Dashboard que avisa qué reponer. El color nunca va solo: siempre lleva texto.
 */
import { stagger } from '@/lib/effects';
import { type LowStockItem } from '@/types/admin/dashboard';
import { Link } from '@inertiajs/react';
import { CircleCheck } from 'lucide-react';

function AllGood({ children }: { children: React.ReactNode }) {
    return (
        <p className="text-muted-foreground flex items-center justify-center gap-2 py-10 text-sm">
            <CircleCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
            {children}
        </p>
    );
}

/** Productos en o bajo su stock mínimo, los más críticos primero. La barra es stock actual contra el mínimo. */
export function LowStockList({ items, count }: { items: LowStockItem[]; count: number }) {
    if (items.length === 0) {
        return <AllGood>Todos los productos están sobre su stock mínimo.</AllGood>;
    }

    return (
        <div className="grid gap-3">
            <ul className="grid gap-3.5">
                {items.map((item, index) => {
                    const empty = item.stock === 0;
                    return (
                        <li key={`${item.id}-${item.branch_id}`} className="min-w-0">
                            <div className="flex items-baseline justify-between gap-3 text-sm">
                                <Link
                                    href={route('admin.inventory.show', { variant: item.id, branch: item.branch_id })}
                                    className="min-w-0 truncate font-medium hover:underline"
                                >
                                    {item.name}
                                </Link>
                                <span className="num shrink-0 font-medium">{empty ? 'Sin stock' : `${item.stock} de ${item.min_stock}`}</span>
                            </div>
                            <div className="bg-muted mt-1.5 h-2 rounded-full">
                                {!empty && (
                                    <div
                                        className="dash-bar h-full rounded-full bg-amber-500"
                                        style={{ ...stagger(index), width: `${Math.max(4, (item.stock / item.min_stock) * 100)}%` }}
                                    />
                                )}
                            </div>
                            <p className="text-muted-foreground mt-1 truncate text-xs">
                                {item.branch} · mínimo {item.min_stock} unidades
                            </p>
                        </li>
                    );
                })}
            </ul>
            {count > items.length && <p className="text-muted-foreground text-xs">Y {count - items.length} más en Inventario.</p>}
        </div>
    );
}
