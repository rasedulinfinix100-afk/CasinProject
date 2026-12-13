import { supabase, SUPABASE_PUBLISHABLE_KEY } from './supabase';

const GAMING_URL = process.env.NEXT_PUBLIC_GAMING_SUPABASE_URL || 'https://tvmzoquucfxtqddmftid.supabase.co';
const GAMING_ANON_KEY = process.env.NEXT_PUBLIC_GAMING_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR2bXpvcXV1Y2Z4dHFkZG1mdGlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4Nzk2NjksImV4cCI6MjExMjQ1NTY2OX0.ttJz_XGiJnywiHVAblgR473759vzis0AECQPKyEQMIU';

export type JackpotARequestResult = {
  data: any | null;
  error: { message: string; code?: string; status?: number } | null;
};

export async function jackpotARequest(body: Record<string, unknown>): Promise<JackpotARequestResult> {
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) {
    return { data: null, error: { message: 'Please sign in to play with your real wallet.', code: 'SIGN_IN_REQUIRED' } };
  }
  try {
    const response = await fetch(GAMING_URL + '/functions/v1/jackpot-a-api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: GAMING_ANON_KEY,
        Authorization: 'Bearer ' + token,
        'x-p1-apikey': SUPABASE_PUBLISHABLE_KEY,
      },
      cache: 'no-store',
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        data: result,
        error: {
          message: result?.message || result?.error || 'Jackpot A request failed.',
          code: typeof result?.error === 'string' ? result.error : undefined,
          status: response.status,
        },
      };
    }
    return { data: result, error: null };
  } catch {
    return { data: null, error: { message: 'Connection lost. Spin status will be reconciled before another bet.', code: 'NETWORK_OUTCOME_UNKNOWN' } };
  }
}
