/**
 * Pieza del Dashboard: barras horizontales de mayor a menor, en un solo color.
 * Sirve para comparar partes: productos, formas de pago, sucursales. Cada fila lleva su valor escrito.
 *
 *   <RankedBars rows={[{ key: 'qr', label: 'QR', value: 120, display: 'Bs 120,00', detail: '40%' }]} />
 */
import { stagger } from '@/lib/effects';
import { Link } from '@inertiajs/react';

export interface RankedRow {
    key: string | number;
    label: string;
    value: number;
    /** Texto del valor al final de la fila */
    display: string;
    /** Dato secundario debajo del nombre o al lado del valor */
    detail?: string;
    href?: string;
}

export function RankedBars({ rows, empty }: { rows: RankedRow[]; empty: string }) {
    if (rows.length === 0) {
        return <p className="text-muted-foreground py-10 text-center text-sm">{empty}</p>;
    }

    const max = Math.max(...rows.map((row) => row.value), 1);

    return (
        <ul className="grid gap-3.5">
            {rows.map((row, index) => (
                <li key={row.key} className="min-w-0">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                        {row.href ? (
                            <Link href={row.href} className="min-w-0 truncate font-medium hover:underline">
                                {row.label}
                            </Link>
                        ) : (
                            <span className="min-w-0 truncate font-medium">{row.label}</span>
                        )}
                        <span className="num shrink-0">
                            {row.display}
                            {row.detail && <span className="text-muted-foreground"> · {row.detail}</span>}
                        </span>
                    </div>
                    <div className="mt-1.5 h-2">
                        <div
                            className="dash-bar h-full rounded-r bg-[var(--chart-1)] transition-[width] duration-500"
                            style={{ ...stagger(index), width: `${Math.max(1, (row.value / max) * 100)}%` }}
                        />
                    </div>
                </li>
            ))}
        </ul>
    );
}
