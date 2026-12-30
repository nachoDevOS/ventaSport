<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // MOVIMIENTOS DE CAJA que no son ventas: ingresos y egresos.
        Schema::create('cash_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cash_session_id')->constrained();
            $table->string('type', 10);                          // ingreso o egreso
            $table->string('method', 20)->default('efectivo');   // efectivo o qr
            $table->decimal('amount', 14, 2);
            $table->string('reason');
            $table->timestamps();
            // REGLA DEL SISTEMA: registerUser_id, registerRole, deleteUser_id, deleteRole, deleteReason y deleted_at
            $table->auditable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('cash_movements');
    }
};
