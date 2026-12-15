const encoder = new TextEncoder();

export async function boundedMultiplier(
  serverSeed: string, roundId: string, clientSeed: string, nonce: number,
  minimum: number, maximum: number,
) {
  const minUnits = Math.round(minimum * 100);
  const maxUnits = Math.round(maximum * 100);
  if (!Number.isSafeInteger(minUnits) || !Number.isSafeInteger(maxUnits) ||
      minUnits < 100 || maxUnits < minUnits || maxUnits > 100000) {
    throw new Error("INVALID_CRASH_BOUNDS");
  }
  const range = BigInt(maxUnits - minUnits + 1);
  const space = 1n << 256n;
  const limit = space - (space % range);
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(serverSeed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  for (let counter = 0; counter < 1000; counter++) {
    const message = `aviator-studio-bounded-v1|${roundId}|${clientSeed}|${nonce}|${counter}`;
    const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
    const bytes = new Uint8Array(digest);
    let candidate = 0n;
    for (const byte of bytes) candidate = (candidate << 8n) | BigInt(byte);
    if (candidate < limit) {
      const selected = BigInt(minUnits) + (candidate % range);
      return Number(selected) / 100;
    }
  }
  throw new Error("RESULT_GENERATION_RETRY_LIMIT");
}



/**
 * 1% house-edge crash distribution (v2).
 * HMAC-SHA256 supplies one uniform 256-bit sample. The inverse crash
 * distribution is floor(99 / (1 - U)) in hundredths, then bounded by
 * the admin-configured minimum and maximum. With a 1.00x minimum,
 * P(crash >= x) is approximately 0.99 / x for x >= 1.
 *
 * The legacy boundedMultiplier above is intentionally retained so old
 * rounds remain independently verifiable.
 */
export async function weightedCrashMultiplier(
  serverSeed: string, roundId: string, clientSeed: string, nonce: number,
  minimum: number, maximum: number,
) {
  const minUnits = Math.round(minimum * 100);
  const maxUnits = Math.round(maximum * 100);
  if (!Number.isSafeInteger(minUnits) || !Number.isSafeInteger(maxUnits) ||
      minUnits < 100 || maxUnits < minUnits || maxUnits > 100000 ||
      !Number.isSafeInteger(nonce) || nonce < 0) {
    throw new Error("INVALID_CRASH_BOUNDS");
  }

  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(serverSeed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const message = `aviator-studio-crash-1pct-v2|${roundId}|${clientSeed}|${nonce}`;
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  const bytes = new Uint8Array(digest);
  let candidate = 0n;
  for (const byte of bytes) candidate = (candidate << 8n) | BigInt(byte);

  const space = 1n << 256n;
  const rawUnits = (99n * space) / (space - candidate);
  const boundedUnits = rawUnits < BigInt(minUnits)
    ? BigInt(minUnits)
    : rawUnits > BigInt(maxUnits) ? BigInt(maxUnits) : rawUnits;
  return Number(boundedUnits) / 100;
}
