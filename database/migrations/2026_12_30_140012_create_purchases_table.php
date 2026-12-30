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
        // COMPRAS a proveedores. No se eliminan: se anulan.
        Schema::create('purchases', function (Blueprint $table) {
            $table->id();
            $table->string('number', 20)->nullable()->unique();  // C-000001, sale del id
            $table->foreignId('branch_id')->constrained();
            $table->foreignId('supplier_id')->constrained();
            $table->string('invoice_number', 50)->nullable();
            $table->date('purchased_at');
            $table->decimal('total', 14, 2)->default(0);
            $table->string('status', 15)->default('registrada')->index(); // registrada o anulada
            $table->string('note')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignId('cancelUser_id')->nullable()->constrained('users');
            $table->string('cancel_reason')->nullable();
            $table->timestamps();

            $table->index(['branch_id', 'purchased_at']);
            // REGLA DEL SISTEMA: registerUser_id, registerRole, deleteUser_id, deleteRole, deleteReason y deleted_at
            $table->auditable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('purchases');
    }
};
