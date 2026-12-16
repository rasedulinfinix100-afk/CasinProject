import { supabase, SUPABASE_PUBLISHABLE_KEY } from "../../../../../lib/supabase";
import type { LimboApiResponse } from "./limbo.types";

const P2_URL = "https://tvmzoquucfxtqddmftid.supabase.co";
const P2_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR2bXpvcXV1Y2Z4dHFkZG1mdGlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4Nzk2NjksImV4cCI6MjExMjQ1NTY2OX0.ttJz_XGiJNywiHVAblgR473759vzis0AECQPKyEQMIU";

export async function callLimboApi(payload: Record<string, unknown>): Promise<LimboApiResponse> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw Object.assign(new Error("SIGN_IN_REQUIRED"), { status: 401 });
  }
  const response = await fetch(P2_URL + "/functions/v1/limbo-player-api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: P2_ANON,
      Authorization: "Bearer " + data.session.access_token,
      "x-p1-apikey": SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({ error: "INVALID_LIMBO_API_RESPONSE" }));
  if (!response.ok && response.status !== 202) {
    throw Object.assign(new Error(String(result?.error ?? "LIMBO_REQUEST_FAILED")), {
      status: response.status, details: result,
    });
  }
  return result as LimboApiResponse;
}
