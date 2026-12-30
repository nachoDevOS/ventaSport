/**
 * Pieza del Dashboard: torta de anillo con su leyenda. SVG sin librerías.
 * Sirve para ver de un vistazo cómo se reparte un total, hasta 6 partes. Cada tramo se dibuja girando al cargar.
 * La leyenda escribe nombre, monto y porcentaje: el color nunca es el único dato.
 *
 *   <DonutChart parts={[{ key: 'qr', label: 'QR', value: 120, color: 'var(--series-2)' }]} centerLabel="cobrado" />
 *
 * Colores: --series-1 a --series-6 (app.css), validados para daltonismo en claro y oscuro.
 */
import { stagger } from '@/lib/effects';
import { money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useState } from 'react';

export interface DonutPart {
    key: string;
    label: string;
    value: number;
    color: string;
}

const SIZE = 168;
const STROKE = 20;
const RADIUS = (SIZE - STROKE) / 2;
/** Separación entre tramos, en partes de 100 */
const GAP = 1.2;

export function DonutChart({ parts, centerLabel, empty }: { parts: DonutPart[]; centerLabel: string; empty: string }) {
    const [hover, setHover] = useState<string | null>(null);
    const total = parts.reduce((sum, part) => sum + part.value, 0);

    if (total === 0) {
        return <p className="text-muted-foreground py-14 text-center text-sm">{empty}</p>;
    }

    const percent = (value: number) => Math.round((value / total) * 100);
    const gap = parts.length > 1 ? GAP : 0;
    const focused = parts.find((part) => part.key === hover);
    let offset = 0;
    const arcs = parts.map((part) => {
        const share = (part.value / total) * 100;
        const arc = { ...part, dash: Math.max(0.2, share - gap), offset };
        offset += share;
        return arc;
    });

    return (
        <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col 2xl:flex-row">
            <div className="relative shrink-0" onMouseLeave={() => setHover(null)}>
                <svg
                    width={SIZE}
                    height={SIZE}
                    viewBox={`0 0 ${SIZE} ${SIZE}`}
                    className="-rotate-90"
                    role="img"
                    aria-label={parts.map((part) => `${part.label}: ${percent(part.value)}%`).join(', ')}
                >
                    <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" className="stroke-muted" strokeWidth={STROKE} />
                    {arcs.map((arc, index) => (
                        <circle
                            key={arc.key}
                            cx={SIZE / 2}
                            cy={SIZE / 2}
                            r={RADIUS}
                            fill="none"
                            pathLength={100}
                            stroke={arc.color}
                            strokeWidth={hover === arc.key ? STROKE + 4 : STROKE}
                            strokeDasharray={`${arc.dash} ${100 - arc.dash}`}
                            strokeDashoffset={-arc.offset}
                            style={stagger(index)}
                            opacity={hover && hover !== arc.key ? 0.35 : 1}
                            className="dash-arc transition-[stroke-width,opacity] duration-200"
                            onMouseEnter={() => setHover(arc.key)}
                        />
                    ))}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-7 text-center">
                    <span className="font-display num text-lg leading-tight font-semibold">{money(focused ? focused.value : total)}</span>
                    <span className="text-muted-foreground mt-0.5 line-clamp-2 text-[11px] leading-tight">
                        {focused ? `${focused.label} · ${percent(focused.value)}%` : centerLabel}
                    </span>
                </div>
            </div>

            <ul className="w-full min-w-0 flex-1 space-y-0.5">
                {parts.map((part) => (
                    <li
                        key={part.key}
                        onMouseEnter={() => setHover(part.key)}
                        onMouseLeave={() => setHover(null)}
                        className={cn('flex items-center gap-2 rounded-md px-2 py-1 text-sm transition-colors', hover === part.key && 'bg-muted')}
                    >
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: part.color }} />
                        <span className="min-w-0 flex-1 truncate">{part.label}</span>
                        <span className="num shrink-0 font-medium">{money(part.value)}</span>
                        <span className="text-muted-foreground num w-9 shrink-0 text-right text-xs">{percent(part.value)}%</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
