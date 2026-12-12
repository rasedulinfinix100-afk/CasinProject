import { supabase } from "./supabase";

const GAMING_URL = process.env.NEXT_PUBLIC_GAMING_SUPABASE_URL || "https://tvmzoquucfxtqddmftid.supabase.co";
const GAMING_ANON_KEY = process.env.NEXT_PUBLIC_GAMING_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR2bXpvcXV1Y2Z4dHFkZG1mdGlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4Nzk2NjksImV4cCI6MjExMjQ1NTY2OX0.ttJz_XGiJnywiHVAblgR473759vzis0AECQPKyEQMIU";

type AviatorPlayerRequestError = { message: string; code?: string; status?: number };
type AviatorPlayerRequestResult = { data: any | null; error: AviatorPlayerRequestError | null };

export async function aviatorPlayerRequest(body: Record<string, unknown>): Promise<AviatorPlayerRequestResult> {
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) return { data: null, error: { message: "Please sign in to use your real wallet.", code: "SIGN_IN_REQUIRED" } };
  try {
    const response = await fetch(GAMING_URL + "/functions/v1/aviator-player-api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: GAMING_ANON_KEY,
        Authorization: "Bearer " + token,
      },
      cache: "no-store",
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return {
      data: result,
      error: {
        message: result?.message || result?.error || "Aviator request failed.",
        code: typeof result?.error === "string" ? result.error : undefined,
        status: response.status,
      },
    };
    return { data: result, error: null };
  } catch {
    // A transport failure is ambiguous: the server may have completed the
    // wallet operation even though the response did not reach this browser.
    // The caller must retain its idempotency key and reconcile before retrying.
    return { data: null, error: { message: "Aviator server is unavailable. The request status is being kept safe; please retry shortly.", code: "NETWORK_OUTCOME_UNKNOWN" } };
  }
}
