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
        // KARDEX: cada entrada o salida de stock es una fila nueva que nunca se edita.
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_variant_id')->constrained();
            $table->foreignId('branch_id')->constrained();
            $table->string('type', 30)->index();                 // StockMovement::TYPES
            $table->integer('quantity');                         // Positivo = entra · negativo = sale
            $table->decimal('unit_cost', 14, 4);
            $table->unsignedInteger('balance');                  // Stock que quedó después del movimiento
            $table->nullableMorphs('reference');                 // Venta o compra que lo originó
            $table->string('note')->nullable();
            $table->timestamps();

            $table->index(['branch_id', 'product_variant_id', 'id']);
            // REGLA DEL SISTEMA: registerUser_id, registerRole, deleteUser_id, deleteRole, deleteReason y deleted_at
            $table->auditable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};
