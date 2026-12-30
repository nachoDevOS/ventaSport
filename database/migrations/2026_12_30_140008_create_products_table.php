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
        // PRODUCTOS: el modelo que se vende (Camiseta titular 2026). Lo que tiene stock y precio es cada VARIANTE (talla + color).
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('type', 15)->index();                 // uniforme o accesorio (Product::TYPES)
            $table->foreignId('category_id')->nullable()->constrained();
            $table->foreignId('brand_id')->nullable()->constrained();
            $table->string('sport', 60)->nullable();             // Fútbol, Básquet, Vóley…
            $table->string('team', 80)->nullable();              // Club, selección o colegio del uniforme
            $table->string('gender', 15)->default('unisex');     // Product::GENDERS
            $table->text('description')->nullable();
            $table->string('image')->nullable();                 // Ruta del .avif que devuelve StorageController::store_image
            $table->unsignedInteger('min_stock')->default(0);    // Aviso de stock bajo, por variante y sucursal. 0 = sin aviso
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index('name');
            // REGLA DEL SISTEMA: registerUser_id, registerRole, deleteUser_id, deleteRole, deleteReason y deleted_at
            $table->auditable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};
