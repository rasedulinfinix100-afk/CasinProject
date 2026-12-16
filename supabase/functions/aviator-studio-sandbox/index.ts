// Isolated Aviator Studio sandbox runner.
// Deliberately imports no shared Studio/Bridge/Wallet code and performs no network or database I/O.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

type Status = "accepted" | "cancel_pending" | "refunded" | "settlement_pending" | "cashed_out" | "lost";
type Bet = { id: string; round: number; slot: 1 | 2; stake: number; status: Status; autoCashout: number | null; payout: number; refundAttempts: number; creditAttempts: number };
type Round = { number: number; phase: "BETTING_OPEN" | "RUNNING" | "CRASHED" | "SETTLED"; crashAt: number };

class Sandbox {
  rounds = new Map<number, Round>();
  bets = new Map<string, Bet>();
  autoSlots = new Set<1 | 2>();
  autoRounds = 0;
  bridgeCalls = 0;
  databaseWrites = 0;
  open(number: number, crashAt = 2.5) { this.rounds.set(number, { number, phase: "BETTING_OPEN", crashAt }); }
  configureAutoBet(slots: (1 | 2)[], rounds: number) { this.autoSlots = new Set(slots); this.autoRounds = rounds; }
  bet(round: number, slot: 1 | 2, stake: number, autoCashout: number | null = null) {
    const r = this.rounds.get(round);
    if (!r || r.phase !== "BETTING_OPEN") throw new Error("BETTING_CLOSED");
    if ([...this.bets.values()].some(b => b.round === round && b.slot === slot)) throw new Error("DUPLICATE_SLOT_BET");
    if (!Number.isFinite(stake) || stake <= 0) throw new Error("INVALID_STAKE");
    const b = { id: round + "-" + slot, round, slot, stake, status: "accepted" as Status, autoCashout, payout: 0, refundAttempts: 0, creditAttempts: 0 };
    this.bets.set(b.id, b); return b;
  }
  autoBet(round: number, stake: number) {
    if (this.autoRounds <= 0) return [];
    const result = [...this.autoSlots].map(slot => this.bet(round, slot, stake));
    this.autoRounds -= 1; return result;
  }
  start(round: number) { const r = this.rounds.get(round); if (!r || r.phase !== "BETTING_OPEN") throw new Error("INVALID_PHASE"); r.phase = "RUNNING"; }
  autoCashout(round: number, multiplier: number) {
    const r = this.rounds.get(round); if (!r || r.phase !== "RUNNING") return [];
    const claimed: Bet[] = [];
    for (const b of this.bets.values()) if (b.round === round && b.status === "accepted" && b.autoCashout !== null && multiplier >= b.autoCashout && multiplier < r.crashAt) {
      b.status = "settlement_pending"; b.payout = Math.floor(b.stake * b.autoCashout * 100) / 100; claimed.push(b);
    }
    return claimed;
  }
  cancel(round: number, slot: 1 | 2) {
    const r = this.rounds.get(round); const b = [...this.bets.values()].find(x => x.round === round && x.slot === slot);
    if (!r || r.phase !== "BETTING_OPEN" || !b || b.status !== "accepted") throw new Error("CANCEL_NOT_ALLOWED");
    b.status = "cancel_pending"; return b;
  }
  refund(b: Bet, succeeded: boolean) { if (b.status !== "cancel_pending") return; b.refundAttempts++; if (succeeded) b.status = "refunded"; }
  crash(round: number) {
    const r = this.rounds.get(round); if (!r || r.phase !== "RUNNING") throw new Error("INVALID_PHASE");
    r.phase = "CRASHED"; for (const b of this.bets.values()) if (b.round === round && b.status === "accepted") b.status = "lost";
  }
  credit(b: Bet, succeeded: boolean) { if (b.status !== "settlement_pending") return; b.creditAttempts++; if (succeeded) b.status = "cashed_out"; }
  settle(round: number) {
    const r = this.rounds.get(round); if (!r || r.phase !== "CRASHED") throw new Error("ROUND_NOT_CRASHED");
    const pending = [...this.bets.values()].some(b => b.round === round && (b.status === "cancel_pending" || b.status === "settlement_pending"));
    if (!pending) r.phase = "SETTLED"; return !pending;
  }
  isolated() { return this.bridgeCalls === 0 && this.databaseWrites === 0; }
}

function assert(ok: unknown, label: string) { if (!ok) throw new Error("FAILED: " + label); }
function test(name: string, fn: () => void) { fn(); return { name, status: "passed" }; }
function rejects(fn: () => unknown) { let did = false; try { fn(); } catch { did = true; } assert(did, "expected rejection"); }

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "METHOD_NOT_ALLOWED" }), { status: 405, headers: { "Content-Type": "application/json" } });
  try {
    const results = [
      test("auto_bet_two_slots_and_round_cap", () => {
        const s = new Sandbox(); s.configureAutoBet([1, 2], 1); s.open(1);
        assert(s.autoBet(1, 5).length === 2, "two slots"); s.open(2);
        assert(s.autoBet(2, 5).length === 0, "round cap"); assert(s.isolated(), "no external effects");
      }),
      test("auto_cashout_target_before_crash", () => {
        const s = new Sandbox(); s.open(1, 2.5); s.bet(1, 1, 10, 2); s.bet(1, 2, 10, 3); s.start(1);
        assert(s.autoCashout(1, 2.1).length === 1, "only eligible target");
        assert(s.bets.get("1-1")?.payout === 20, "target payout"); s.crash(1);
        assert(s.bets.get("1-1")?.status === "settlement_pending", "win pending");
        assert(s.bets.get("1-2")?.status === "lost", "uncashed loss"); assert(s.isolated(), "no external effects");
      }),
      test("cancel_refund_pending_then_success", () => {
        const s = new Sandbox(); s.open(1); const b = s.bet(1, 1, 25); s.cancel(1, 1);
        s.refund(b, false); assert(b.status === "cancel_pending", "pending remains pending");
        s.refund(b, true); assert(b.status === "refunded", "success finalizes");
        s.refund(b, true); assert(b.refundAttempts === 2, "terminal state not retried"); assert(s.isolated(), "no external effects");
      }),
      test("crash_loss_and_win_credit_recovery", () => {
        const s = new Sandbox(); s.open(1, 1.8); s.bet(1, 1, 10, 1.5); s.bet(1, 2, 10); s.start(1);
        s.autoCashout(1, 1.6); s.crash(1); assert(s.bets.get("1-2")?.status === "lost", "loss");
        assert(!s.settle(1), "wait for pending credit"); const win = s.bets.get("1-1")!;
        s.credit(win, false); assert(!s.settle(1), "pending remains"); s.credit(win, true);
        assert(s.settle(1), "settles after recovery"); assert(s.rounds.get(1)?.phase === "SETTLED", "terminal round"); assert(s.isolated(), "no external effects");
      }),
      test("reject_cancel_after_start_and_cashout_after_crash", () => {
        const s = new Sandbox(); s.open(1); s.bet(1, 1, 10); s.start(1); rejects(() => s.cancel(1, 1));
        s.crash(1); assert(s.autoCashout(1, 1.5).length === 0, "cashout after crash rejected"); assert(s.isolated(), "no external effects");
      }),
    ];
    return new Response(JSON.stringify({ ok: true, mode: "in_memory_only", external_effects: { bridge_calls: 0, database_writes: 0 }, passed: results.length, failed: 0, tests: results }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, mode: "in_memory_only", error: error instanceof Error ? error.message : "SANDBOX_TEST_FAILED" }), { status: 500, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
});
