import { boundedMultiplier } from "./aviator-studio-fairness-core.ts";

function assertEquals(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) throw new Error(message + ": expected " + String(expected) + ", got " + String(actual));
}

async function assertRejects(run: () => Promise<unknown>, message: string) {
  let rejected = false;
  try { await run(); } catch { rejected = true; }
  if (!rejected) throw new Error(message + ": expected rejection");
}

Deno.test("bounded HMAC-SHA256 deterministic published vector", async () => {
  const result = await boundedMultiplier(
    "studio-test-server-seed-2026",
    "123e4567-e89b-12d3-a456-426614174000",
    "studio-test-client-seed",
    42,
    1,
    1000,
  );
  assertEquals(result, 967.17, "deterministic multiplier");
});

Deno.test("equal bounds always return the disclosed exact multiplier", async () => {
  const result = await boundedMultiplier(
    "studio-test-server-seed-2026",
    "123e4567-e89b-12d3-a456-426614174000",
    "studio-test-client-seed",
    42,
    10,
    10,
  );
  assertEquals(result, 10, "equal-bound multiplier");
});

Deno.test("bounded result is reproducible and stays inside configured range", async () => {
  const args = [
    "another-studio-seed",
    "123e4567-e89b-12d3-a456-426614174001",
    "player-seed",
    7,
    3.25,
    7.75,
  ] as const;
  const first = await boundedMultiplier(...args);
  const second = await boundedMultiplier(...args);
  assertEquals(first, second, "repeat result");
  if (first < 3.25 || first > 7.75 || Math.round(first * 100) !== first * 100) {
    throw new Error("result outside configured two-decimal range");
  }
});

Deno.test("invalid or inverted crash bounds are rejected", async () => {
  const base = ["seed", "round-id", "client", 1] as const;
  await assertRejects(() => boundedMultiplier(...base, 0.99, 10), "minimum below 1x");
  await assertRejects(() => boundedMultiplier(...base, 10, 9), "inverted bounds");
  await assertRejects(() => boundedMultiplier(...base, 1, 1000.01), "maximum above 1000x");
});
