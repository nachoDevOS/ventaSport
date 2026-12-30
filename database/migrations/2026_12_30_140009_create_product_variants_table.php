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
        // VARIANTES: una talla y un color de un producto. Un accesorio sin talla ni color tiene una sola.
        Schema::create('product_variants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained();
            $table->foreignId('size_id')->nullable()->constrained();
            $table->foreignId('color_id')->nullable()->constrained();
            $table->string('sku', 40)->unique();                 // Código interno. Si se deja vacío, lo genera el sistema
            $table->string('barcode', 60)->nullable()->unique(); // Código de barras del fabricante
            $table->decimal('sale_price', 12, 2);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['product_id', 'size_id', 'color_id']);
            // REGLA DEL SISTEMA: registerUser_id, registerRole, deleteUser_id, deleteRole, deleteReason y deleted_at
            $table->auditable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('product_variants');
    }
};
