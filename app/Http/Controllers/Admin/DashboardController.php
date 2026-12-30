<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Services\DashboardMetrics;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Controlador del Dashboard.
 * Tiene un solo método (__invoke), por eso en la ruta se usa así: Route::get(..., DashboardController::class)
 */
class DashboardController extends Controller
{
    /**
     * GET /dashboard?days=30&branch=1 — Abre el dashboard con los bloques que el usuario puede ver.
     * Todos entran aquí, así que cada bloque revisa su permiso: un cajero no debe ver ganancias ni datos de otras cuentas.
     * Cada clave del array de Inertia::render() llega como "prop" a resources/js/pages/admin/dashboard.tsx
     */
    public function __invoke(Request $request, DashboardMetrics $metrics): Response
    {
        $user = $request->user();
        $allowed = $user->allowedBranchIds();
        $days = in_array($request->integer('days'), DashboardMetrics::PERIODS, true) ? $request->integer('days') : 30;
        $branchId = $request->integer('branch') ?: null;
        abort_if($branchId && ! in_array($branchId, $allowed), 403);
        $branches = $branchId ? [$branchId] : $allowed;
        $canSeeSales = $user->can('reportes.ver');

        return Inertia::render('admin/dashboard', [
            'filters' => ['days' => $days, 'branch' => $branchId],
            'periods' => DashboardMetrics::PERIODS,
            'branches' => Branch::whereIn('id', $allowed)->orderBy('name')->get(['id', 'name']),
            // En funciones: la actualización en vivo pide solo sales, mySales e inventory, y así no recalcula el resto
            'sales' => fn () => $canSeeSales ? $metrics->sales($branches, $days) : null,
            'mySales' => fn () => ! $canSeeSales && $user->can('ventas.crear') ? $metrics->salesOfSeller($user, $branches) : null,
            'inventory' => fn () => $user->can('inventario.ver') ? $metrics->inventory($branches) : null,
            'users' => fn () => $user->can('usuarios.ver') ? $metrics->users() : null,
        ]);
    }
}
