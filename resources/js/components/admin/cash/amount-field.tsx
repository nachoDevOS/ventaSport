/**
 * MONTO GENERAL DE LA CAJA: un solo campo grande en Bs, al abrir y al cerrar el turno.
 * No se cuentan billetes ni monedas: el cajero escribe cuánto efectivo hay en total.
 *
 *   <AmountField id="amount" value={data.amount} onChange={(v) => setData('amount', v)} hint="Efectivo con el que empiezas" />
 */
import InputError from '@/components/shared/input-error';
import { cn } from '@/lib/utils';

interface Props {
    id: string;
    value: string;
    onChange: (value: string) => void;
    hint?: string;
    error?: string;
    autoFocus?: boolean;
    className?: string;
}

export function AmountField({ id, value, onChange, hint, error, autoFocus, className }: Props) {
    return (
        <div className={cn('grid gap-2', className)}>
            <label
                htmlFor={id}
                className={cn(
                    'flex cursor-text items-baseline gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-4 transition-shadow focus-within:ring-2 focus-within:ring-emerald-500/40',
                    error && 'border-red-400 focus-within:ring-red-300',
                )}
            >
                <span className="font-display text-xl font-semibold text-emerald-700/70 dark:text-emerald-400/70">Bs</span>
                <input
                    id={id}
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={value}
                    autoFocus={autoFocus}
                    aria-invalid={error ? true : undefined}
                    onChange={(e) => onChange(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="font-display num w-full min-w-0 [appearance:textfield] bg-transparent text-right text-3xl font-bold text-emerald-700 outline-none placeholder:text-emerald-700/30 dark:text-emerald-400 dark:placeholder:text-emerald-400/30 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
            </label>
            {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
            <InputError message={error} />
        </div>
    );
}
