/**
 * PIEZAS DE PRODUCTO que se repiten en productos, inventario, compras y ventas:
 *   <ProductPhoto path={product.image} type={product.type} name={product.name} />  foto o ícono según el tipo
 *   <ColorDot hex="#d92626" name="Rojo" />                                         muestra redonda del color
 *   <VariantTag size="M" color="Rojo" hex="#d92626" />                             etiqueta "Talla M · Rojo"
 *   variantText('M', 'Rojo') → "M · Rojo"
 */
import { StoredImage } from '@/components/admin/common/image-upload';
import { cn } from '@/lib/utils';
import { Shirt, Volleyball } from 'lucide-react';

/** Talla y color en palabras. Un accesorio sin talla ni color queda en "Único". */
export function variantText(size: string | null | undefined, color: string | null | undefined): string {
    return [size, color].filter(Boolean).join(' · ') || 'Único';
}

/** "1 unidad" / "3 unidades" */
export function unitsText(count: number): string {
    return `${count.toLocaleString('es')} ${count === 1 ? 'unidad' : 'unidades'}`;
}

export function ProductIcon({ type, className }: { type?: string | null; className?: string }) {
    const Icon = type === 'accesorio' ? Volleyball : Shirt;
    return <Icon className={className} />;
}

export function ProductPhoto({ path, name, type, className }: { path?: string | null; name: string; type?: string | null; className?: string }) {
    return (
        <StoredImage path={path} alt={name} fallback={<ProductIcon type={type} className="size-4" />} className={cn('size-12 shrink-0', className)} />
    );
}

export function ColorDot({ hex, name, className }: { hex: string | null | undefined; name?: string | null; className?: string }) {
    return (
        <span
            title={name ?? undefined}
            aria-hidden
            className={cn('inline-block size-3 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/25', !hex && 'bg-muted', className)}
            style={hex ? { backgroundColor: hex } : undefined}
        />
    );
}

export function VariantTag({
    size,
    color,
    hex,
    className,
}: {
    size: string | null | undefined;
    color: string | null | undefined;
    hex?: string | null;
    className?: string;
}) {
    return (
        <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
            {color && <ColorDot hex={hex} name={color} />}
            <span className="font-semibold">{size ? `Talla ${size}` : (color ?? 'Único')}</span>
            {size && color && <span className="text-muted-foreground">{color}</span>}
        </span>
    );
}
