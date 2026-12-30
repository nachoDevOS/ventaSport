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
        // SUCURSALES: tiendas y almacenes. El stock, las cajas y las ventas pertenecen a una.
        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20)->unique();
            $table->string('name');
            $table->string('address')->nullable();
            $table->string('phone', 30)->nullable();
            $table->boolean('is_warehouse')->default(false); // true = almacén: guarda mercadería, no vende
            $table->boolean('is_active')->default(true);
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
        Schema::dropIfExists('branches');
    }
};
