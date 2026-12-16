import { supabase } from "./supabase";

const GAMING_URL = process.env.NEXT_PUBLIC_GAMING_SUPABASE_URL || "https://tvmzoquucfxtqddmftid.supabase.co";
const GAMING_ANON_KEY = process.env.NEXT_PUBLIC_GAMING_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR2bXpvcXV1Y2Z4dHFkZG1mdGlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4Nzk2NjksImV4cCI6MjExMjQ1NTY2OX0.ttJz_XGiJnywiHVAblgR473759vzis0AECQPKyEQMIU";
export async function aviatorStudioRequest(functionName: string, body: Record<string, unknown>, signal?: AbortSignal) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (sessionError || !token) return { data: null, error: { message: "Please sign in to continue." } };
  try {
    const response = await fetch(`${GAMING_URL}/functions/v1/${functionName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: GAMING_ANON_KEY, Authorization: "Bearer " + token },
      cache: "no-store", body: JSON.stringify(body), signal,
    });
    const data = await response.json().catch(() => ({}));
    // Treat application-level pending/error payloads as failures even when the
    // Edge Function uses HTTP 202. A pending debit/refund/credit is not success.
    if (!response.ok || (typeof data?.error === "string" && data.error.length > 0)) {
      return { data, error: { message: data?.message || data?.error || "Aviator Studio request failed.", status: response.status } };
    }
    return { data, error: null };
  } catch {
    return { data: null, error: { message: "Aviator Studio server is unavailable." } };
  }
}

export async function aviatorStudioStream(signal: AbortSignal) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (sessionError || !token) throw new Error("Please sign in to continue.");
  const response = await fetch(`${GAMING_URL}/functions/v1/aviator-studio-player-api`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: GAMING_ANON_KEY, Authorization: "Bearer " + token },
    cache: "no-store",
    body: JSON.stringify({ action: "stream" }),
    signal,
  });
  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload?.error || "Aviator Studio live connection failed.");
  }
  return response;
}
