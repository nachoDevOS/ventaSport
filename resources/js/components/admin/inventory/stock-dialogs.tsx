/**
 * DIÁLOGOS DE INVENTARIO sobre una talla en una sucursal:
 *   AdjustDialog   → entrada, salida o baja a mano, siempre con motivo (InventoryController@adjust)
 *   TransferDialog → pasar unidades a otra sucursal en el momento (InventoryController@transfer)
 */
import { QuantityInput } from '@/components/admin/common/quantity-input';
import { SegmentedControl } from '@/components/admin/common/segmented-control';
import { SimpleSelect } from '@/components/admin/common/simple-select';
import { unitsText, variantText } from '@/components/admin/products/variant-parts';
import InputError from '@/components/shared/input-error';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { money } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type Option, type Variant } from '@/types/admin/store';
import { useForm } from '@inertiajs/react';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { FormEventHandler } from 'react';

interface DialogProps {
    variant: Variant;
    /** Lo que hay ahora en la sucursal */
    stock: number;
    unitCost: number;
    branch: Option;
    onClose: () => void;
}

/** Nombres cortos para los botones (los largos los usa el kardex). */
const SHORT_LABELS: Record<string, string> = { ajuste_entrada: 'Entrada', ajuste_salida: 'Salida', baja: 'Baja' };
const TYPE_HINTS: Record<string, string> = {
    ajuste_entrada: 'Suma unidades: inventario inicial o conteo con sobrante.',
    ajuste_salida: 'Resta unidades: conteo con faltante o error de carga.',
    baja: 'Resta unidades dañadas o perdidas. Cuenta como pérdida en Reportes.',
};

export function AdjustDialog({ variant, stock, unitCost, branch, movementTypes, onClose }: DialogProps & { movementTypes: Record<string, string> }) {
    const { data, setData, post, processing, errors } = useForm({
        product_variant_id: variant.id,
        branch_id: branch.id,
        type: 'ajuste_entrada',
        quantity: '',
        unit_cost: unitCost > 0 ? String(unitCost) : '',
        note: '',
    });
    const isEntry = data.type === 'ajuste_entrada';
    const next = stock + (isEntry ? 1 : -1) * Number(data.quantity || 0);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.inventory.adjust'), { preserveScroll: true, onSuccess: onClose });
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Ajustar stock</DialogTitle>
                    <DialogDescription>
                        {variant.product.name} · {variantText(variant.size?.name, variant.color?.name)} · {branch.name}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="grid gap-4">
                    <div className="grid gap-2">
                        <SegmentedControl
                            label="Tipo de ajuste"
                            className="justify-self-start"
                            options={Object.entries(movementTypes).map(([value, label]) => ({ value, label: SHORT_LABELS[value] ?? label }))}
                            value={data.type}
                            onChange={(type) => setData('type', type)}
                        />
                        <p className="text-muted-foreground text-xs">{TYPE_HINTS[data.type]}</p>
                        <InputError message={errors.type} />
                    </div>
                    <div className={cn('grid gap-4', isEntry && 'grid-cols-2')}>
                        <div className="grid content-start gap-2">
                            <Label htmlFor="adjust-quantity">Cantidad</Label>
                            <QuantityInput
                                id="adjust-quantity"
                                autoFocus
                                min={1}
                                max={isEntry ? undefined : stock}
                                value={data.quantity}
                                onChange={(value) => setData('quantity', value)}
                            />
                            <InputError message={errors.quantity} />
                        </div>
                        {isEntry && (
                            <div className="grid content-start gap-2">
                                <Label htmlFor="adjust-cost">Costo por unidad (Bs)</Label>
                                <Input
                                    id="adjust-cost"
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    inputMode="decimal"
                                    className="num"
                                    value={data.unit_cost}
                                    placeholder={money(unitCost, false)}
                                    onChange={(e) => setData('unit_cost', e.target.value)}
                                />
                                <InputError message={errors.unit_cost} />
                            </div>
                        )}
                    </div>
                    <StockChange from={stock} to={next} />
                    <div className="grid gap-2">
                        <Label htmlFor="adjust-note">Motivo</Label>
                        <Input
                            id="adjust-note"
                            value={data.note}
                            maxLength={255}
                            onChange={(e) => setData('note', e.target.value)}
                            placeholder={isEntry ? 'Inventario inicial, conteo…' : 'Conteo, costura rota…'}
                        />
                        <InputError message={errors.note} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            className="btn-brand"
                            disabled={processing || Number(data.quantity) < 1 || next < 0 || data.note.trim() === ''}
                        >
                            {processing && <LoaderCircle className="animate-spin" />} Guardar ajuste
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function TransferDialog({
    variant,
    stock,
    branch,
    destinations,
    onClose,
}: Omit<DialogProps, 'unitCost'> & {
    /** Sucursales activas (la de origen se saca de la lista) */
    destinations: Option[];
}) {
    const options = destinations.filter((option) => option.id !== branch.id);
    const { data, setData, post, processing, errors } = useForm({
        product_variant_id: variant.id,
        branch_id: branch.id,
        to_branch_id: options.length === 1 ? String(options[0].id) : '',
        quantity: '',
        note: '',
    });
    const next = stock - Number(data.quantity || 0);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('admin.inventory.transfer'), { preserveScroll: true, onSuccess: onClose });
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Traspasar a otra sucursal</DialogTitle>
                    <DialogDescription>
                        {variant.product.name} · {variantText(variant.size?.name, variant.color?.name)} · sale de {branch.name}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="grid gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="to-branch">Sucursal que recibe</Label>
                        <SimpleSelect
                            id="to-branch"
                            options={options}
                            value={data.to_branch_id}
                            onChange={(value) => setData('to_branch_id', value)}
                            placeholder="Elige la sucursal"
                        />
                        <InputError message={errors.to_branch_id} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="transfer-quantity">Cantidad</Label>
                        <QuantityInput
                            id="transfer-quantity"
                            min={1}
                            max={stock}
                            value={data.quantity}
                            onChange={(value) => setData('quantity', value)}
                        />
                        <InputError message={errors.quantity} />
                    </div>
                    <StockChange from={stock} to={next} />
                    <div className="grid gap-2">
                        <Label htmlFor="transfer-note">Nota</Label>
                        <Input
                            id="transfer-note"
                            value={data.note}
                            maxLength={150}
                            onChange={(e) => setData('note', e.target.value)}
                            placeholder="Opcional"
                        />
                        <InputError message={errors.note} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            className="btn-brand"
                            disabled={processing || !data.to_branch_id || Number(data.quantity) < 1 || next < 0}
                        >
                            {processing && <LoaderCircle className="animate-spin" />} Traspasar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** "Stock en la sucursal: 12 → 15 unidades" (rojo si pide más de lo que hay). */
function StockChange({ from, to }: { from: number; to: number }) {
    return (
        <div className={cn('bg-muted/50 flex items-center justify-between rounded-lg px-3 py-2 text-sm', to < 0 && 'bg-red-500/10 text-red-600')}>
            <span className="text-muted-foreground">Stock en la sucursal</span>
            <span className="num flex items-center gap-2 font-semibold">
                {from.toLocaleString('es')} <ArrowRight className="size-3.5" /> {to < 0 ? `solo hay ${unitsText(from)}` : unitsText(to)}
            </span>
        </div>
    );
}
