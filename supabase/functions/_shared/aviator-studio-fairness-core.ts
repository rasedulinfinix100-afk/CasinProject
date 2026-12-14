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

