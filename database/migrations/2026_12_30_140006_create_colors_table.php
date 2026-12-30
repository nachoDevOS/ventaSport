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
        // COLORES de los productos, con su muestra para reconocerlos de un vistazo.
        Schema::create('colors', function (Blueprint $table) {
            $table->id();
            $table->string('name', 60)->unique();
            $table->char('hex', 7)->default('#9CA3AF'); // Muestra: #RRGGBB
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
        Schema::dropIfExists('colors');
    }
};
