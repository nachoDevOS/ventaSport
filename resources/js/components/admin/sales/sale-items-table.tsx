import { ProductPhoto, VariantTag } from '@/components/admin/products/variant-parts';
import { money } from '@/lib/format';
import { type Sale } from '@/types/admin/store';

/** Productos vendidos: talla y color, código, cantidad × precio y total de la línea. */
export function SaleItemsTable({ sale }: { sale: Sale }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
                <thead className="text-muted-foreground text-left text-[11px] tracking-wider uppercase">
                    <tr className="border-b">
                        <th className="px-4 py-2 font-medium">Producto</th>
                        <th className="px-4 py-2 font-medium">Talla y color</th>
                        <th className="px-4 py-2 font-medium">Código</th>
                        <th className="px-4 py-2 text-right font-medium">Cantidad</th>
                        <th className="px-4 py-2 text-right font-medium">Precio</th>
                        <th className="px-4 py-2 text-right font-medium">Total</th>
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {(sale.items ?? []).map(({ id, variant, quantity, unit_price, total }) => (
                        <tr key={id}>
                            <td className="px-4 py-2">
                                <div className="flex items-center gap-3">
                                    <ProductPhoto
                                        path={variant.product.image}
                                        name={variant.product.name}
                                        type={variant.product.type}
                                        className="size-9"
                                    />
                                    <div className="min-w-0">
                                        <p className="font-medium">{variant.product.name}</p>
                                        {variant.product.brand && <p className="text-muted-foreground text-xs">{variant.product.brand.name}</p>}
                                    </div>
                                </div>
                            </td>
                            <td className="px-4 py-2">
                                <VariantTag size={variant.size?.name} color={variant.color?.name} hex={variant.color?.hex} />
                            </td>
                            <td className="num text-muted-foreground px-4 py-2">{variant.sku}</td>
                            <td className="num px-4 py-2 text-right">{quantity}</td>
                            <td className="num px-4 py-2 text-right">{money(unit_price)}</td>
                            <td className="num px-4 py-2 text-right font-medium">{money(total)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
