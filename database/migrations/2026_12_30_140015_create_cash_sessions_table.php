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
        // TURNOS DE CAJA. Se abre y se cierra con un MONTO GENERAL: no hay corte de billetes.
        Schema::create('cash_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('cash_register_id')->constrained();
            $table->foreignId('branch_id')->constrained();
            $table->foreignId('user_id')->constrained();
            $table->timestamp('opened_at')->useCurrent();
            $table->decimal('opening_amount', 14, 2);            // Efectivo con el que se abre
            $table->timestamp('closed_at')->nullable();
            $table->decimal('expected_amount', 14, 2)->nullable(); // Efectivo que debería haber al cerrar
            $table->decimal('counted_amount', 14, 2)->nullable();  // Efectivo que el cajero dice que hay
            $table->decimal('difference', 14, 2)->nullable();      // Contado − esperado: negativo = falta
            $table->string('close_note')->nullable();
            $table->string('status', 15)->default('abierta')->index(); // abierta, pendiente o cerrada
            $table->timestamp('reviewed_at')->nullable();
            $table->foreignId('reviewUser_id')->nullable()->constrained('users');
            $table->string('review_note')->nullable();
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
        Schema::dropIfExists('cash_sessions');
    }
};
