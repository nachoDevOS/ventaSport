/**
 * Pieza del Dashboard: cuántas ventas hay por día de la semana y hora. Sirve para planear turnos.
 * Un solo tono: más oscuro = más ventas. Muestra de la primera a la última hora con ventas, y al menos 8 a 20 h.
 * Al pasar el mouse, la línea de arriba da el dato exacto.
 */
import { stagger } from '@/lib/effects';
import { cn } from '@/lib/utils';
import { type HourlySale } from '@/types/admin/dashboard';
import { useState } from 'react';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
/** Fuerza del color de cada nivel (el nivel 0 es "sin ventas") */
const LEVELS = [0, 22, 42, 62, 82, 100];
const DEFAULT_FIRST_HOUR = 8;
const DEFAULT_LAST_HOUR = 20;

const shade = (level: number) => (level === 0 ? 'var(--muted)' : `color-mix(in oklab, var(--chart-1) ${LEVELS[level]}%, var(--muted))`);
const levelOf = (count: number, max: number) => (count === 0 ? 0 : Math.max(1, Math.ceil((count / max) * (LEVELS.length - 1))));

export function SalesHeatmap({ data }: { data: HourlySale[] }) {
    const [hover, setHover] = useState<HourlySale | null>(null);

    if (data.length === 0) {
        return <p className="text-muted-foreground py-16 text-center text-sm">Sin ventas en el período.</p>;
    }

    const counts = new Map(data.map((slot) => [`${slot.weekday}-${slot.hour}`, slot.count]));
    const max = Math.max(...data.map((slot) => slot.count));
    const firstHour = Math.min(DEFAULT_FIRST_HOUR, ...data.map((slot) => slot.hour));
    const lastHour = Math.max(DEFAULT_LAST_HOUR, ...data.map((slot) => slot.hour));
    const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, index) => firstHour + index);
    const busiest = data.reduce((best, slot) => (slot.count > best.count ? slot : best));
    const shown = hover ?? busiest;

    return (
        <div className="grid gap-3">
            <p className="text-sm">
                <span className="text-muted-foreground">{hover ? '' : 'Hora más movida: '}</span>
                <span className="num font-medium">
                    {WEEKDAYS[shown.weekday - 1]} {shown.hour}:00 · {shown.count} {shown.count === 1 ? 'venta' : 'ventas'}
                </span>
            </p>

            <div className="overflow-x-auto" onMouseLeave={() => setHover(null)}>
                <div
                    role="img"
                    aria-label={`Ventas por día y hora. La hora más movida es ${WEEKDAYS[busiest.weekday - 1]} a las ${busiest.hour}:00, con ${busiest.count} ventas.`}
                    className="grid min-w-[26rem] gap-0.5"
                    style={{ gridTemplateColumns: `2.25rem repeat(${hours.length}, minmax(0, 1fr))` }}
                >
                    {WEEKDAYS.map((label, index) => (
                        <div key={label} className="contents">
                            <span className="text-muted-foreground flex items-center text-[11px]">{label}</span>
                            {hours.map((hour, hourIndex) => {
                                const count = counts.get(`${index + 1}-${hour}`) ?? 0;
                                return (
                                    <div
                                        key={hour}
                                        onMouseEnter={() => setHover({ weekday: index + 1, hour, count })}
                                        className={cn(
                                            'dash-cell h-6 rounded-sm',
                                            hover?.weekday === index + 1 && hover.hour === hour && 'ring-foreground ring-1',
                                        )}
                                        style={{ ...stagger(index * 3 + hourIndex), background: shade(levelOf(count, max)) }}
                                    />
                                );
                            })}
                        </div>
                    ))}

                    <span />
                    {hours.map((hour) => (
                        <span key={hour} className="text-muted-foreground num mt-1 text-center text-[10px]">
                            {hour % 2 === 0 ? hour : ''}
                        </span>
                    ))}
                </div>
            </div>

            <div className="text-muted-foreground flex items-center justify-end gap-1.5 text-[11px]">
                Menos
                {LEVELS.map((_, level) => (
                    <span key={level} className="size-3 rounded-sm" style={{ background: shade(level) }} />
                ))}
                Más
            </div>
        </div>
    );
}
