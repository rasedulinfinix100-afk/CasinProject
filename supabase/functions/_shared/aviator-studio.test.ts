import { boundedMultiplier } from "./aviator-studio-fairness-core.ts";

Deno.test("Aviator Studio bounded HMAC deterministic vector", async () => {
  const actual = await boundedMultiplier(
    "studio-test-seed-0001",
    "00000000-0000-4000-8000-000000000001",
    "studio-client-seed",
    7,
    1,
    1000,
  );
  if (actual !== 55.36) {
    throw new Error(`Expected 55.36, received ${actual}`);
  }
});

Deno.test("Aviator Studio rejects invalid crash bounds", async () => {
  let rejected = false;
  try {
    await boundedMultiplier("seed", "round", "client", 1, 0.99, 1000);
  } catch (error) {
    rejected = error instanceof Error && error.message === "INVALID_CRASH_BOUNDS";
  }
  if (!rejected) throw new Error("Invalid minimum crash bound was not rejected");
});
