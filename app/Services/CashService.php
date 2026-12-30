<?php

namespace App\Services;

use App\Exceptions\BusinessException;
use App\Models\CashMovement;
use App\Models\CashRegister;
use App\Models\CashSession;
use App\Models\SalePayment;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * CAJA sin corte de billetes: se abre y se cierra escribiendo un MONTO GENERAL.
 *
 *   open()        → el cajero escribe con cuánto efectivo empieza
 *   addMovement() → ingresos y egresos (gastos), en efectivo o por QR
 *   close()       → el cajero escribe cuánto efectivo hay; se compara con lo esperado
 *   approve()     → un supervisor aprueba un cierre con diferencia grande
 *
 * Efectivo esperado = monto inicial + ventas en efectivo + ingresos − egresos (solo los de efectivo).
 * Saldo por QR = ventas por QR + ingresos QR − egresos QR. No entra al efectivo: se muestra aparte.
 */
class CashService
{
    /** Turno abierto del usuario (null si no tiene). */
    public function currentSession(User $user): ?CashSession
    {
        return CashSession::where('user_id', $user->id)->where('status', CashSession::OPEN)->first();
    }

    public function open(CashRegister $register, User $user, float $openingAmount): CashSession
    {
        $this->ensureNotNegative($openingAmount);

        return DB::transaction(function () use ($register, $user, $openingAmount): CashSession {
            // Bloquea la caja y al usuario: dos aperturas a la vez no pueden dejar dos turnos abiertos
            $register = CashRegister::whereKey($register->id)->lockForUpdate()->firstOrFail();
            User::whereKey($user->id)->lockForUpdate()->first();

            if (! $register->is_active) {
                throw new BusinessException("La caja {$register->name} está desactivada.");
            }
            if (! in_array($register->branch_id, $user->allowedBranchIds())) {
                throw new BusinessException('Solo puedes abrir cajas de tu sucursal.');
            }
            if (CashSession::where('cash_register_id', $register->id)->where('status', CashSession::OPEN)->exists()) {
                throw new BusinessException("La caja {$register->name} ya tiene un turno abierto.");
            }
            if ($this->currentSession($user)) {
                throw new BusinessException('Ya tienes un turno de caja abierto. Ciérralo antes de abrir otro.');
            }

            return CashSession::create([
                'cash_register_id' => $register->id,
                'branch_id' => $register->branch_id,
                'user_id' => $user->id,
                'opened_at' => now(),
                'opening_amount' => round($openingAmount, 2),
                'status' => CashSession::OPEN,
            ]);
        });
    }

    /**
     * @param  string  $method  'efectivo' o 'qr' (CashMovement::METHODS)
     */
    public function addMovement(CashSession $session, string $type, float $amount, string $reason, string $method = 'efectivo'): CashMovement
    {
        if (! array_key_exists($type, CashMovement::TYPES)) {
            throw new BusinessException('Tipo de movimiento no válido.');
        }
        if (! array_key_exists($method, CashMovement::METHODS)) {
            throw new BusinessException('Forma de pago no válida.');
        }
        if ($amount <= 0) {
            throw new BusinessException('El monto debe ser mayor a cero.');
        }

        return DB::transaction(function () use ($session, $type, $amount, $reason, $method): CashMovement {
            // Bloquea el turno: dos salidas a la vez no pueden gastar el mismo dinero
            $session = CashSession::whereKey($session->id)->lockForUpdate()->firstOrFail();
            $this->ensureOpen($session);

            if ($type !== 'ingreso') {
                $summary = $this->summary($session);

                if ($method === 'qr' && round($amount, 2) > $summary['qr_balance']) {
                    throw new BusinessException('No hay suficiente dinero por QR en este turno para ese gasto (hay Bs '.number_format($summary['qr_balance'], 2).').');
                }
                if ($method === 'efectivo' && round($amount, 2) > $summary['expected']) {
                    throw new BusinessException('No hay suficiente efectivo en la caja para esa salida.');
                }
            }

            return $session->movements()->create(['type' => $type, 'method' => $method, 'amount' => round($amount, 2), 'reason' => $reason]);
        });
    }

    /**
     * Resumen del turno: de dónde sale el efectivo esperado y cuánto entró por otras formas de pago.
     * income / expense son solo los de efectivo; los de QR van en qr_income / qr_expense.
     * by_method: solo lo cobrado en ventas.
     *
     * @return array{opening: float, cash_sales: float, income: float, expense: float, expected: float,
     *     qr_income: float, qr_expense: float, qr_balance: float,
     *     sales_count: int, sales_total: float, by_method: array<string, float>}
     */
    public function summary(CashSession $session): array
    {
        $payments = SalePayment::query()
            ->join('sales', 'sales.id', '=', 'sale_payments.sale_id')
            ->where('sales.cash_session_id', $session->id)
            ->where('sales.status', 'completada')
            ->groupBy('sale_payments.method')
            ->selectRaw('sale_payments.method, SUM(sale_payments.amount) as total')
            ->pluck('total', 'method')
            ->map(fn ($total) => round((float) $total, 2));

        /** @var array<string, float> $movements  clave "tipo.forma", ej. "egreso.qr" */
        $movements = $session->movements()
            ->groupBy('type', 'method')
            ->selectRaw('type, method, SUM(amount) as total')
            ->get()
            ->mapWithKeys(fn (CashMovement $row): array => ["{$row->type}.{$row->method}" => (float) $row->getAttribute('total')])
            ->all();

        $opening = (float) $session->opening_amount;
        $cashSales = $payments['efectivo'] ?? 0.0;
        $income = $movements['ingreso.efectivo'] ?? 0.0;
        $expense = $movements['egreso.efectivo'] ?? 0.0;
        $qrIncome = $movements['ingreso.qr'] ?? 0.0;
        $qrExpense = $movements['egreso.qr'] ?? 0.0;
        $sales = $session->sales()->where('status', 'completada');

        return [
            'opening' => $opening,
            'cash_sales' => $cashSales,
            'income' => $income,
            'expense' => $expense,
            'expected' => round($opening + $cashSales + $income - $expense, 2),
            'qr_income' => round($qrIncome, 2),
            'qr_expense' => round($qrExpense, 2),
            'qr_balance' => round(($payments['qr'] ?? 0.0) + $qrIncome - $qrExpense, 2),
            'sales_count' => (clone $sales)->count(),
            'sales_total' => round((float) (clone $sales)->sum('total'), 2),
            'by_method' => $payments->all(),
        ];
    }

    /**
     * Resumen que puede ver ese usuario. Con config('tienda.show_expected_cash') = false, el cajero de un turno abierto
     * recibe "expected" en null: cuenta su caja sin saber cuánto debería dar.
     *
     * @return array<string, mixed>
     */
    public function summaryFor(CashSession $session, User $user): array
    {
        $summary = $this->summary($session);
        if ($session->isOpen() && $session->user_id === $user->id && ! config('tienda.show_expected_cash')) {
            $summary['expected'] = null;
        }

        return $summary;
    }

    public function expectedCash(CashSession $session): float
    {
        return $this->summary($session)['expected'];
    }

    /**
     * Cierre: $countedAmount es el efectivo total que hay en la caja. Si la diferencia con lo esperado supera
     * config('tienda.cash_difference_limit'): hay que explicarla (note) y el turno queda "pendiente" hasta que
     * un supervisor lo apruebe.
     */
    public function close(CashSession $session, float $countedAmount, ?string $note = null): CashSession
    {
        $this->ensureNotNegative($countedAmount);

        return DB::transaction(function () use ($session, $countedAmount, $note): CashSession {
            $session = CashSession::whereKey($session->id)->lockForUpdate()->firstOrFail();
            $this->ensureOpen($session);

            $expected = $this->expectedCash($session);
            $counted = round($countedAmount, 2);
            $difference = round($counted - $expected, 2);
            $overLimit = abs($difference) > (float) config('tienda.cash_difference_limit');

            if ($overLimit && blank($note)) {
                throw new BusinessException('La diferencia es grande: escribe una observación que la explique.');
            }

            $session->forceFill([
                'closed_at' => now(),
                'expected_amount' => $expected,
                'counted_amount' => $counted,
                'difference' => $difference,
                'close_note' => $note,
                'status' => $overLimit ? CashSession::PENDING : CashSession::CLOSED,
            ])->save();

            return $session;
        });
    }

    /** Un supervisor revisa un cierre con diferencia grande. */
    public function approve(CashSession $session, User $user, ?string $note = null): CashSession
    {
        if ($session->status !== CashSession::PENDING) {
            throw new BusinessException('Este turno no está pendiente de revisión.');
        }
        if ($session->user_id === $user->id) {
            throw new BusinessException('No puedes aprobar el cierre de tu propio turno.');
        }

        $session->forceFill([
            'status' => CashSession::CLOSED,
            'reviewed_at' => now(),
            'reviewUser_id' => $user->id,
            'review_note' => $note,
        ])->save();

        return $session;
    }

    public function ensureOpen(CashSession $session): void
    {
        if (! $session->isOpen()) {
            throw new BusinessException('El turno de caja ya está cerrado.');
        }
    }

    private function ensureNotNegative(float $amount): void
    {
        if ($amount < 0) {
            throw new BusinessException('El monto no puede ser negativo.');
        }
    }
}
