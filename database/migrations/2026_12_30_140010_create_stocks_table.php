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
        // STOCK de cada variante en cada sucursal. Solo lo cambia App\Services\InventoryService.
        Schema::create('stocks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_variant_id')->constrained();
            $table->foreignId('branch_id')->constrained();
            $table->unsignedInteger('quantity')->default(0);
            $table->decimal('unit_cost', 14, 4)->default(0);     // Costo promedio ponderado de lo que hay
            $table->timestamps();

            $table->unique(['product_variant_id', 'branch_id']);
            // REGLA DEL SISTEMA: registerUser_id, registerRole, deleteUser_id, deleteRole, deleteReason y deleted_at
            $table->auditable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stocks');
    }
};
