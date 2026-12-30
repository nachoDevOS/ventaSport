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
        // VENTAS. No se eliminan: se anulan mientras su turno de caja siga abierto.
        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->string('number', 20)->nullable()->unique();  // V-000001, sale del id
            $table->foreignId('branch_id')->constrained();
            $table->foreignId('cash_session_id')->constrained();
            $table->foreignId('customer_id')->nullable()->constrained();
            $table->string('customer_name')->nullable();         // Copia del nombre al momento de vender
            $table->string('customer_document', 30)->nullable();
            $table->decimal('subtotal', 14, 2);
            $table->decimal('discount', 14, 2)->default(0);      // Descuento general en Bs
            $table->string('discount_reason', 100)->nullable();
            $table->decimal('total', 14, 2);
            $table->decimal('cash_received', 14, 2)->default(0); // Efectivo que entregó el cliente
            $table->decimal('change', 14, 2)->default(0);        // Cambio que se le dio
            $table->string('status', 15)->default('completada')->index(); // completada o anulada
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignId('cancelUser_id')->nullable()->constrained('users');
            $table->string('cancel_reason')->nullable();
            $table->timestamps();

            $table->index(['branch_id', 'created_at']);
            // REGLA DEL SISTEMA: registerUser_id, registerRole, deleteUser_id, deleteRole, deleteReason y deleted_at
            $table->auditable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sales');
    }
};
