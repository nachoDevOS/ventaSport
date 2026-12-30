import { type CSSProperties } from 'react';

/** Entrada en cascada: cada elemento de una lista espera un poco más que el anterior (variable --i de app.css). */
export function stagger(index: number): CSSProperties {
    return { '--i': index } as CSSProperties;
}
