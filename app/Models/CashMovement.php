<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;

/**
 * Entrada o salida de dinero de un turno que no es una venta (siempre con su motivo).
 * Un gasto por QR sale del QR cobrado en el turno, no del efectivo de la caja.
 */
class CashMovement extends Model
{
    use Auditable;

    /** Lo que se puede registrar hoy. */
    public const TYPES = [
        'ingreso' => 'Ingreso',
        'egreso' => 'Egreso',
    ];

    /**
     * Nombres para mostrar, incluidos los tipos que ya no se registran.
     * 'retiro' (retiro parcial de efectivo) se quitó el 30/12/2026: los antiguos se siguen viendo y restan del efectivo.
     */
    public const LABELS = self::TYPES + ['retiro' => 'Retiro parcial'];

    /** De dónde sale o adónde entra el dinero. */
    public const METHODS = [
        'efectivo' => 'Efectivo',
        'qr' => 'QR',
    ];

    protected $fillable = ['cash_session_id', 'type', 'method', 'amount', 'reason'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }
}
