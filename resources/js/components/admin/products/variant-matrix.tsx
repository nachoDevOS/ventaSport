/**
 * CUADRO DE TALLAS: una fila por color y una columna por talla, con el stock de cada cruce.
 * Rojo = sin stock, ámbar = en o bajo el mínimo. Con `href` cada celda lleva al kardex de esa talla.
 */
import { ColorDot } from '@/components/admin/products/variant-parts';
import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';

export interface VariantRow {
    id: number;
    sku: string;
    barcode: string | null;
    is_active: boolean;
    size: string | null;
    color: string | null;
    hex: string | null;
    price: number;
    stock: number;
    /** Stock por sucursal: { id de la sucursal: cantidad } */
    stocks: Record<string, number>;
}

interface Props {
    /** Ya vienen ordenadas por talla y color */
    variants: VariantRow[];
    minStock: number;
    /** Stock a mostrar (por defecto el de todas las sucursales) */
    stockOf?: (variant: VariantRow) => number;
    href?: (variant: VariantRow) => string;
}

export function VariantMatrix({ variants, minStock, stockOf = (variant) => variant.stock, href }: Props) {
    const sizes = [...new Set(variants.map((variant) => variant.size))];
    const colors = [...new Map(variants.map((variant) => [variant.color, variant.hex])).entries()];
    const totalOf = (list: VariantRow[]) => list.reduce((sum, variant) => sum + stockOf(variant), 0);

    if (variants.length === 0) {
        return <p className="text-muted-foreground py-6 text-center text-sm">Este producto no tiene tallas ni colores.</p>;
    }

    return (
        <div className="bg-card overflow-x-auto rounded-lg border">
            <table className="w-full text-[13px]">
                <thead className="text-muted-foreground bg-muted/40 text-[11px] font-semibold tracking-wider uppercase">
                    <tr className="border-b">
                        <th className="px-4 py-2 text-left">Color</th>
                        {sizes.map((size) => (
                            <th key={size} className="px-2 py-2 text-center">
                                {size ?? 'Única'}
                            </th>
                        ))}
                        <th className="px-4 py-2 text-right">Total</th>
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {colors.map(([color, hex]) => (
                        <tr key={color}>
                            <td className="px-4 py-2 font-medium whitespace-nowrap">
                                <span className="inline-flex items-center gap-2">
                                    {color && <ColorDot hex={hex} name={color} className="size-4" />}
                                    {color ?? 'Único'}
                                </span>
                            </td>
                            {sizes.map((size) => {
                                const variant = variants.find((v) => v.color === color && v.size === size);
                                if (!variant) {
                                    return (
                                        <td key={size} className="text-muted-foreground/50 px-2 py-2 text-center">
                                            —
                                        </td>
                                    );
                                }
                                const stock = stockOf(variant);
                                const className = cn(
                                    'num inline-flex min-w-12 items-center justify-center rounded-md px-2 py-1 font-semibold',
                                    stock === 0
                                        ? 'bg-red-500/10 text-red-700 dark:text-red-400'
                                        : stock <= minStock
                                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                                          : 'bg-muted/60',
                                    !variant.is_active && 'line-through opacity-50',
                                );
                                const title = `${variant.sku}${variant.is_active ? '' : ' · no se vende'}`;
                                return (
                                    <td key={size} className="px-2 py-2 text-center">
                                        {href ? (
                                            <Link href={href(variant)} title={title} className={cn(className, 'hover:ring-primary/40 hover:ring-2')}>
                                                {stock.toLocaleString('es')}
                                            </Link>
                                        ) : (
                                            <span title={title} className={className}>
                                                {stock.toLocaleString('es')}
                                            </span>
                                        )}
                                    </td>
                                );
                            })}
                            <td className="num px-4 py-2 text-right font-semibold">
                                {totalOf(variants.filter((v) => v.color === color)).toLocaleString('es')}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
