/**
 * Pieza del Dashboard: número que sube desde 0 al cargar y se desliza a su valor nuevo cuando llegan datos en vivo.
 * Con "reducir movimiento" en el sistema operativo se muestra directo.
 */
import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 900;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const defaultFormat = (value: number) => Math.round(value).toLocaleString('es');

export function AnimatedNumber({ value, format = defaultFormat }: { value: number; format?: (value: number) => string }) {
    const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
    const current = useRef(shown);

    useEffect(() => {
        if (reducedMotion()) {
            setShown(value);
            return;
        }

        const from = current.current;
        const startedAt = performance.now();
        let frame = requestAnimationFrame(function step(now) {
            const progress = Math.min(1, (now - startedAt) / DURATION_MS);
            current.current = from + (value - from) * (1 - (1 - progress) ** 3);
            setShown(current.current);
            if (progress < 1) {
                frame = requestAnimationFrame(step);
            }
        });

        return () => cancelAnimationFrame(frame);
    }, [value]);

    return <>{format(shown)}</>;
}
