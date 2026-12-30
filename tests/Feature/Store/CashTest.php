<?php

namespace Tests\Feature\Store;

use App\Exceptions\BusinessException;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashSession;
use App\Services\CashService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * CAJA sin corte de billetes: apertura y cierre con un monto general, movimientos y diferencias.
 */
class CashTest extends TestCase
{
    use RefreshDatabase, StoreHelpers;

    private CashService $cash;

    private Branch $branch;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cash = app(CashService::class);
        $this->branch = Branch::factory()->create();
    }

    public function test_the_register_opens_with_a_single_amount_and_goes_to_the_pos()
    {
        $register = CashRegister::factory()->create(['branch_id' => $this->branch->id]);
        $cashier = $this->userWithRole('Cajero', $this->branch);

        $this->actingAs($cashier)->post('/admin/cash/open', ['cash_register_id' => $register->id, 'amount' => 250.5])
            ->assertRedirect(route('admin.pos'))->assertSessionHas('success');

        $session = CashSession::firstOrFail();
        $this->assertEquals(250.5, $session->opening_amount);
        $this->assertSame([$this->branch->id, 'abierta'], [$session->branch_id, $session->status]);
        $this->get('/admin/pos')->assertOk();
    }

    public function test_the_opening_amount_can_be_zero_but_not_empty_or_negative()
    {
        $register = CashRegister::factory()->create(['branch_id' => $this->branch->id]);
        $this->actingAs($this->userWithRole('Cajero', $this->branch));

        $this->post('/admin/cash/open', ['cash_register_id' => $register->id])->assertSessionHasErrors('amount');
        $this->post('/admin/cash/open', ['cash_register_id' => $register->id, 'amount' => -1])->assertSessionHasErrors('amount');
        $this->post('/admin/cash/open', ['cash_register_id' => $register->id, 'amount' => 0])->assertSessionHasNoErrors();
        $this->assertSame(1, CashSession::count());
    }

    public function test_a_register_and_a_cashier_have_only_one_open_session()
    {
        $cashier = $this->userWithRole('Cajero', $this->branch);
        $session = $this->openCash($cashier, $this->branch);
        $other = $this->userWithRole('Cajero', $this->branch);

        $this->actingAs($other)->post('/admin/cash/open', ['cash_register_id' => $session->cash_register_id, 'amount' => 0])
            ->assertSessionHas('error', fn (string $error) => str_contains($error, 'ya tiene un turno abierto'));
        $free = CashRegister::factory()->create(['branch_id' => $this->branch->id]);
        $this->actingAs($cashier)->post('/admin/cash/open', ['cash_register_id' => $free->id, 'amount' => 0])
            ->assertSessionHas('error', fn (string $error) => str_contains($error, 'Ya tienes un turno'));
        $this->assertSame(1, CashSession::count());
    }

    public function test_only_active_registers_of_my_branch_can_be_opened()
    {
        $cashier = $this->userWithRole('Cajero', $this->branch);
        $foreign = CashRegister::factory()->create();
        $inactive = CashRegister::factory()->create(['branch_id' => $this->branch->id, 'is_active' => false]);

        foreach ([$foreign, $inactive] as $register) {
            $this->actingAs($cashier)->post('/admin/cash/open', ['cash_register_id' => $register->id, 'amount' => 0])->assertSessionHas('error');
        }
        $this->get('/admin/cash')->assertInertia(fn ($page) => $page->component('admin/cash/index', false)->has('registers', 0));
    }

    public function test_expected_cash_adds_cash_sales_and_movements_and_keeps_qr_apart()
    {
        $shirt = $this->variant(10, $this->branch, 20, 5);
        $cashier = $this->userWithRole('Cajero', $this->branch);
        $session = $this->openCash($cashier, $this->branch, 100);

        $this->sell($cashier, [$shirt->id => 3], ['efectivo' => 50]);
        $this->sell($cashier, [$shirt->id => 4], ['qr' => 40]);
        $this->post('/admin/cash/movement', ['type' => 'ingreso', 'amount' => 15, 'reason' => 'Sencillo'])->assertSessionHas('success', 'Ingreso en efectivo registrado.');
        $this->post('/admin/cash/movement', ['type' => 'egreso', 'amount' => 5, 'reason' => 'Pasajes'])->assertSessionHas('success');
        $this->post('/admin/cash/movement', ['type' => 'egreso', 'method' => 'qr', 'amount' => 25, 'reason' => 'Flete'])->assertSessionHas('success', 'Egreso por QR registrado.');

        $summary = $this->cash->summary($session);
        $this->assertEquals([140, 15, 2, 70], [$summary['expected'], $summary['qr_balance'], $summary['sales_count'], $summary['sales_total']]);
    }

    public function test_expenses_cannot_exceed_the_money_of_their_own_method()
    {
        $cashier = $this->userWithRole('Cajero', $this->branch);
        $session = $this->openCash($cashier, $this->branch, 100);
        $this->actingAs($cashier);

        $this->post('/admin/cash/movement', ['type' => 'egreso', 'amount' => 100.01, 'reason' => 'X'])->assertSessionHas('error');
        $this->post('/admin/cash/movement', ['type' => 'egreso', 'method' => 'qr', 'amount' => 1, 'reason' => 'X'])->assertSessionHas('error');
        $this->post('/admin/cash/movement', ['type' => 'egreso', 'amount' => 10])->assertSessionHasErrors('reason');
        $this->post('/admin/cash/movement', ['type' => 'retiro', 'amount' => 1, 'reason' => 'X'])->assertSessionHasErrors('type');

        $this->assertSame(0, $session->movements()->count());
    }

    public function test_closing_compares_the_amount_with_the_expected_cash()
    {
        $cashier = $this->userWithRole('Cajero', $this->branch);
        $session = $this->openCash($cashier, $this->branch, 100);

        $this->actingAs($cashier)->post('/admin/cash/close', ['amount' => 98.5])->assertRedirect(route('admin.cash.sessions.show', $session))->assertSessionHas('success');

        $session->refresh();
        $this->assertSame('cerrada', $session->status);
        $this->assertEquals([100, 98.5, -1.5], [$session->expected_amount, $session->counted_amount, $session->difference]);
        $this->get('/admin/pos')->assertRedirect(route('admin.cash.index'));
    }

    public function test_a_big_difference_needs_a_note_and_another_person_to_approve_it()
    {
        $manager = $this->userWithRole('Encargado', $this->branch);
        $session = $this->openCash($manager, $this->branch, 100);

        $this->actingAs($manager)->post('/admin/cash/close', ['amount' => 50])->assertSessionHas('error');
        $this->assertSame('abierta', $session->fresh()->status);
        $this->post('/admin/cash/close', ['amount' => 50, 'note' => 'Faltan 50, se revisará'])->assertRedirect();
        $this->assertSame('pendiente', $session->fresh()->status);

        // Nadie aprueba su propio cierre
        $this->post("/admin/cash/sessions/{$session->id}/approve")->assertSessionHas('error');
        $supervisor = $this->userWithRole('Encargado', $this->branch);
        $this->actingAs($supervisor)->post("/admin/cash/sessions/{$session->id}/approve", ['note' => 'Revisado'])->assertSessionHas('success');
        $this->assertSame(['cerrada', $supervisor->id], [$session->fresh()->status, $session->fresh()->reviewUser_id]);
    }

    public function test_a_closed_session_takes_no_more_movements()
    {
        $session = $this->openCash($this->userWithRole('Cajero', $this->branch), $this->branch, 100);
        $this->cash->close($session, 100);

        $this->expectException(BusinessException::class);
        $this->cash->addMovement($session, 'ingreso', 10, 'Tarde');
    }

    public function test_with_blind_closing_the_cashier_does_not_receive_the_expected_cash()
    {
        config(['tienda.show_expected_cash' => false]);
        $cashier = $this->userWithRole('Cajero', $this->branch);
        $this->openCash($cashier, $this->branch, 100);

        $this->actingAs($cashier)->get('/admin/cash')->assertInertia(fn ($page) => $page->where('summary.expected', null)->where('cash.summary.expected', null));
    }

    public function test_cashiers_only_see_their_own_sessions()
    {
        $session = $this->openCash($this->userWithRole('Cajero', $this->branch), $this->branch);

        $this->actingAs($this->userWithRole('Cajero', $this->branch))->get("/admin/cash/sessions/{$session->id}")->assertForbidden();
        $this->get('/admin/cash/sessions')->assertInertia(fn ($page) => $page->has('sessions.data', 0));
        $this->actingAs($this->userWithRole('Encargado', $this->branch))->get("/admin/cash/sessions/{$session->id}")
            ->assertInertia(fn ($page) => $page->component('admin/cash/show', false)->where('session.id', $session->id));
        $this->actingAs($this->userWithRole('Encargado', Branch::factory()->create()))->get("/admin/cash/sessions/{$session->id}")->assertForbidden();
    }
}
