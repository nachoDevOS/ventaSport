<?php

namespace Tests\Unit;

use App\Support\PermissionCatalog;
use Tests\TestCase;

/** Catálogo de permisos (config/roles.php). No usa la base de datos. */
class PermissionCatalogTest extends TestCase
{
    public function test_every_permission_is_module_dot_action(): void
    {
        config(['roles.modules' => [
            'ventas' => ['label' => 'Ventas', 'actions' => ['ver', 'crear']],
            'caja' => ['label' => 'Caja', 'actions' => ['operar']],
        ]]);

        $this->assertSame(['ventas.ver', 'ventas.crear', 'caja.operar'], PermissionCatalog::all());
        $this->assertSame('', PermissionCatalog::matrix()['modules'][0]['description']);
    }

    /** Un error de escritura en config/roles.php dejaría a un rol sin permiso, sin avisar. */
    public function test_the_initial_roles_only_use_permissions_that_exist(): void
    {
        foreach (config('roles.defaults') as $role => $permissions) {
            $unknown = array_diff($permissions, ['*'], PermissionCatalog::all());

            $this->assertSame([], array_values($unknown), "El rol {$role} usa permisos que no existen.");
        }
    }

    public function test_every_action_has_a_name_for_the_roles_screen(): void
    {
        $used = collect(config('roles.modules'))->pluck('actions')->flatten()->unique();

        $this->assertSame([], $used->diff(array_keys(config('roles.actions')))->values()->all());
    }
}
