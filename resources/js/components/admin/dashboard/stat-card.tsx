/**
 * Pieza del Dashboard (se usa en pages/admin/dashboard.tsx).
 */
import { AnimatedNumber } from '@/components/admin/dashboard/animated-number';
import { cn } from '@/lib/utils';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface Kpi {
    label: string;
    value: number;
    /** Cómo se escribe el número (ej: money). Por defecto, entero. */
    format?: (value: number) => string;
    /** Texto chico debajo del número */
    hint: string;
    /** Variación en % contra el período anterior (opcional) */
    trend?: number | null;
    /** Proporción 0–100 que se dibuja como barra fina (opcional) */
    ratio?: number;
    /** Valores en orden, para una línea chica de tendencia (opcional) */
    spark?: number[];
}

// Divisores entre celdas: 2 columnas en celular y tablet, 4 en escritorio
const cellBorders = ['', 'border-l', 'border-t xl:border-t-0 xl:border-l', 'border-t border-l xl:border-t-0'];

/** Franja de indicadores: una sola tarjeta dividida en celdas, una por métrica. */
export function KpiStrip({ items }: { items: Kpi[] }) {
    return (
        <div className="surface grid grid-cols-2 overflow-hidden rounded-xl xl:grid-cols-4">
            {items.map((kpi, i) => (
                <div key={kpi.label} className={cn('flex min-w-0 flex-col gap-3 p-4 sm:p-5', cellBorders[i])}>
                    <p className="text-muted-foreground text-xs sm:text-sm">{kpi.label}</p>
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <p className="font-display num text-2xl leading-none font-semibold sm:text-3xl">
                            <AnimatedNumber value={kpi.value} format={kpi.format} />
                        </p>
                        {kpi.trend !== undefined && kpi.trend !== null && <Trend value={kpi.trend} />}
                    </div>
                    {kpi.spark && <Sparkline values={kpi.spark} />}
                    {kpi.ratio !== undefined ? (
                        <div className="space-y-1.5">
                            <div className="bg-muted h-1 overflow-hidden rounded-full">
                                <div className="bg-primary h-full rounded-full" style={{ width: `${kpi.ratio}%` }} />
                            </div>
                            <p className="text-muted-foreground text-xs">{kpi.hint}</p>
                        </div>
                    ) : (
                        <p className="text-muted-foreground text-xs">{kpi.hint}</p>
                    )}
                </div>
            ))}
        </div>
    );
}

/** Línea chica de tendencia, sin ejes: solo muestra la forma. El punto marca el último valor. */
function Sparkline({ values }: { values: number[] }) {
    const width = 120;
    const height = 24;
    const pad = 3;
    const max = Math.max(...values, 1);
    const x = (index: number) => pad + (index / Math.max(1, values.length - 1)) * (width - pad * 2);
    const y = (value: number) => height - pad - (value / max) * (height - pad * 2);
    const last = values.length - 1;

    return (
        <svg viewBox={`0 0 ${width} ${height}`} className="h-6 w-full max-w-32" aria-hidden="true">
            <polyline
                pathLength={1}
                className="dash-line"
                points={values.map((value, index) => `${x(index)},${y(value)}`).join(' ')}
                fill="none"
                stroke="var(--chart-1)"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle cx={x(last)} cy={y(values[last])} r={2.5} fill="var(--chart-1)" />
        </svg>
    );
}

/** Variación porcentual: verde si sube, rojo si baja. */
function Trend({ value }: { value: number }) {
    const up = value >= 0;
    return (
        <span
            className={cn(
                'num inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-medium',
                up ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/10 text-red-700 dark:text-red-400',
            )}
        >
            {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
            {Math.abs(value)}%
        </span>
    );
}
