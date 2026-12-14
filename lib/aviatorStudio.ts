import { supabase } from "./supabase";

const GAMING_URL = process.env.NEXT_PUBLIC_GAMING_SUPABASE_URL || "https://tvmzoquucfxtqddmftid.supabase.co";
const GAMING_ANON_KEY = process.env.NEXT_PUBLIC_GAMING_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJ0dm16b3F1dWNmeHRxZGRtZnRpZCIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzk2ODc5NjY5LCJleHAiOjIxMTI0NTU2Njl9.ttJz_XGiJnywiHVAblgR473759vzis0AECQPKyEQMIU";
export async function aviatorStudioRequest(functionName: string, body: Record<string, unknown>) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (sessionError || !token) return { data: null, error: { message: "Please sign in to continue." } };
  try {
    const response = await fetch(`${GAMING_URL}/functions/v1/${functionName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: GAMING_ANON_KEY, Authorization: "Bearer " + token },
      cache: "no-store", body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return { data, error: { message: data?.message || data?.error || "Aviator Studio request failed.", status: response.status } };
    return { data, error: null };
  } catch {
    return { data: null, error: { message: "Aviator Studio server is unavailable." } };
  }
}
