<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;

return new class extends Migration
{
    /**
     * Crea los permisos de los módulos de la tienda y los roles Encargado, Cajero y Almacenero (config/roles.php).
     */
    public function up(): void
    {
        Artisan::call('permissions:sync');
    }

    /**
     * Nada que deshacer: permissions:sync deja la base igual al catálogo cada vez que corre.
     */
    public function down(): void {}
};
