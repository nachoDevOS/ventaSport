import { cn } from '@/lib/utils';

/** Nivel de stock en palabras y color: Agotado, Stock bajo o Disponible. */
export function StockLevel({ stock, minStock }: { stock: number; minStock: number }) {
    const level =
        stock <= 0
            ? { label: 'Agotado', dot: 'bg-red-500' }
            : stock <= minStock
              ? { label: 'Stock bajo', dot: 'bg-amber-500' }
              : { label: 'Disponible', dot: 'bg-emerald-500' };

    return (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className={cn('size-1.5 rounded-full', level.dot)} /> {level.label}
        </span>
    );
}
