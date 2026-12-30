/**
 * Pieza del Dashboard: ventas por día del período. SVG en píxeles, sin librerías.
 * Dos líneas sobre un solo eje en Bs: ventas (con sombra suave) y ganancia. Se dibujan al cargar.
 * El día de mayor venta lleva punto y etiqueta; los demás valores salen al pasar el mouse (o con ← → teniendo
 * el foco). La tabla oculta da los mismos datos a los lectores de pantalla.
 */
import { compact, niceMax, shortDay, useWidth } from '@/components/admin/common/chart-utils';
import { formatDay, money } from '@/lib/format';
import { type DailySale } from '@/types/admin/dashboard';
import { useState } from 'react';

const MARGIN = { top: 16, right: 14, bottom: 24, left: 46 };
const X_LABELS = 6;

/** height: alto en píxeles, para acompañar a los paneles de al lado. */
export function SalesTrendChart({ data, height = 300 }: { data: DailySale[]; height?: number }) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [active, setActive] = useState<number | null>(null);

    const peak = data.reduce((best, day, index) => (day.total > data[best].total ? index : best), 0);
    if (data[peak].total === 0) {
        return <p className="text-muted-foreground py-16 text-center text-sm">Sin ventas en el período.</p>;
    }

    const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
    const plotHeight = height - MARGIN.top - MARGIN.bottom;
    const top = niceMax(data[peak].total);
    const step = data.length > 1 ? plotWidth / (data.length - 1) : 0;
    const x = (index: number) => MARGIN.left + index * step;
    const y = (value: number) => MARGIN.top + plotHeight - (value / top) * plotHeight;
    const line = data.map((day, index) => `${index === 0 ? 'M' : 'L'}${x(index)},${y(day.total)}`).join(' ');
    const profitLine = data.map((day, index) => `${index === 0 ? 'M' : 'L'}${x(index)},${y(Math.max(0, day.profit))}`).join(' ');
    const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
    const labelEvery = Math.max(1, Math.ceil(data.length / X_LABELS));
    const current = active === null ? null : data[active];
    const moveTo = (index: number) => setActive(Math.min(data.length - 1, Math.max(0, index)));

    return (
        <div className="relative">
            <div className="text-muted-foreground mb-2 flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1.5">
                    <span className="h-0.5 w-4 rounded-full bg-[var(--chart-1)]" /> Ventas
                </span>
                <span className="flex items-center gap-1.5">
                    <span className="h-0.5 w-4 rounded-full bg-[var(--series-3)]" /> Ganancia
                </span>
            </div>
            <div ref={ref} className="w-full">
                {width > 0 && (
                    <svg
                        width={width}
                        height={height}
                        tabIndex={0}
                        role="img"
                        aria-label={`Ventas por día. Mejor día: ${formatDay(data[peak].day)}, ${money(data[peak].total)}`}
                        className="focus-visible:ring-ring block touch-pan-y rounded-md outline-none focus-visible:ring-2"
                        onPointerMove={(event) => {
                            const box = event.currentTarget.getBoundingClientRect();
                            moveTo(step ? Math.round((event.clientX - box.left - MARGIN.left) / step) : 0);
                        }}
                        onPointerLeave={() => setActive(null)}
                        onBlur={() => setActive(null)}
                        onKeyDown={(event) => {
                            if (event.key === 'ArrowRight') moveTo((active ?? -1) + 1);
                            if (event.key === 'ArrowLeft') moveTo((active ?? data.length) - 1);
                        }}
                    >
                        {[0, 1, 2, 3, 4].map((part) => {
                            const value = (top / 4) * part;
                            return (
                                <g key={part}>
                                    <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(value)} y2={y(value)} className="stroke-border" />
                                    <text x={MARGIN.left - 8} y={y(value) + 4} textAnchor="end" className="fill-muted-foreground num text-[11px]">
                                        {compact(value)}
                                    </text>
                                </g>
                            );
                        })}

                        {data.map(
                            (day, index) =>
                                (data.length - 1 - index) % labelEvery === 0 && (
                                    <text
                                        key={day.day}
                                        x={x(index)}
                                        y={height - 6}
                                        textAnchor={index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle'}
                                        className="fill-muted-foreground num text-[11px]"
                                    >
                                        {shortDay(day.day)}
                                    </text>
                                ),
                        )}

                        <path d={area} fill="var(--chart-1)" fillOpacity={0.1} className="dash-area" />
                        <path
                            d={line}
                            pathLength={1}
                            fill="none"
                            stroke="var(--chart-1)"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="dash-line"
                        />
                        <path
                            d={profitLine}
                            pathLength={1}
                            fill="none"
                            stroke="var(--series-3)"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="dash-line"
                        />

                        {active === null ? (
                            <g>
                                <circle cx={x(peak)} cy={y(data[peak].total)} r={4} fill="var(--chart-1)" stroke="var(--card)" strokeWidth={2} />
                                <text
                                    x={x(peak)}
                                    y={y(data[peak].total) - 10}
                                    textAnchor={peak < 2 ? 'start' : peak > data.length - 3 ? 'end' : 'middle'}
                                    className="fill-foreground num text-[11px] font-semibold"
                                >
                                    {money(data[peak].total)}
                                </text>
                            </g>
                        ) : (
                            <g>
                                <line x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={y(0)} className="stroke-foreground/30" />
                                <circle
                                    cx={x(active)}
                                    cy={y(Math.max(0, data[active].profit))}
                                    r={4}
                                    fill="var(--series-3)"
                                    stroke="var(--card)"
                                    strokeWidth={2}
                                />
                                <circle cx={x(active)} cy={y(data[active].total)} r={5} fill="var(--chart-1)" stroke="var(--card)" strokeWidth={2} />
                            </g>
                        )}
                    </svg>
                )}
            </div>

            {current && active !== null && (
                <div
                    className="bg-popover text-popover-foreground pointer-events-none absolute top-2 z-10 rounded-lg border px-3 py-2 text-xs shadow-md"
                    style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
                >
                    <p className="font-medium">{formatDay(current.day)}</p>
                    <p className="num mt-0.5">
                        {money(current.total)} <span className="text-muted-foreground">· {current.count} ventas</span>
                    </p>
                    <p className="num">
                        {money(current.profit)} <span className="text-muted-foreground">de ganancia</span>
                    </p>
                </div>
            )}

            {/* El sr-only va en un div: una <table> ignora el alto de 1px y con muchos días estira la página */}
            <div className="sr-only">
                <table>
                    <caption>Ventas por día</caption>
                    <thead>
                        <tr>
                            <th>Día</th>
                            <th>Total</th>
                            <th>Ganancia</th>
                            <th>Ventas</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.map((day) => (
                            <tr key={day.day}>
                                <td>{formatDay(day.day)}</td>
                                <td>{money(day.total)}</td>
                                <td>{money(day.profit)}</td>
                                <td>{day.count}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
