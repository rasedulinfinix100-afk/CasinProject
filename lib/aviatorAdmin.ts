import { supabase } from './supabase';

export const GAMING_URL = process.env.NEXT_PUBLIC_GAMING_SUPABASE_URL || 'https://tvmzoquucfxtqddmftid.supabase.co';
export const GAMING_ANON_KEY = process.env.NEXT_PUBLIC_GAMING_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR2bXpvcXV1Y2Z4dHFkZG1mdGlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4Nzk2NjksImV4cCI6MjExMjQ1NTY2OX0.ttJz_XGiJNywiHVAblgR473759vzis0AECQPKyEQMIU';

export async function aviatorAdminRequest(body: Record<string, unknown>) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    return { data: null, error: { message: 'Please sign in again to verify Main Admin access.' } };
  }
  try {
    const response = await fetch(GAMING_URL + '/functions/v1/aviator-admin-control', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: GAMING_ANON_KEY,
        Authorization: 'Bearer ' + data.session.access_token,
      },
      cache: 'no-store',
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { data: result, error: { message: result?.error || 'Aviator Admin request failed.' } };
    return { data: result, error: null };
  } catch {
    return { data: null, error: { message: 'Project 2 Admin service is currently unreachable.' } };
  }
}

export async function aviatorAdminAccessRequest(body: Record<string, unknown>) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    return { data: null, error: { message: 'Please sign in again to verify Admin access.' } };
  }
  try {
    const response = await fetch(GAMING_URL + '/functions/v1/game-admin-access', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: GAMING_ANON_KEY,
        Authorization: 'Bearer ' + data.session.access_token,
      },
      cache: 'no-store',
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { data: result, error: { message: result?.error || 'Game Admin request failed.' } };
    return { data: result, error: null };
  } catch {
    return { data: null, error: { message: 'Project 2 Game Admin service is currently unreachable.' } };
  }
}


export async function aviatorVirtualActivityAdminRequest(body: Record<string, unknown>) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    return { data: null, error: { message: 'Please sign in again to verify Aviator Admin access.' } };
  }
  try {
    const response = await fetch(GAMING_URL + '/functions/v1/aviator-virtual-activity-admin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: GAMING_ANON_KEY,
        Authorization: 'Bearer ' + data.session.access_token,
      },
      cache: 'no-store',
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { data: result, error: { message: result?.error || 'Virtual Activity Admin request failed.' } };
    return { data: result, error: null };
  } catch {
    return { data: null, error: { message: 'Virtual Activity Admin service is currently unreachable.' } };
  }
}


export async function rewardEngineRequest(body: Record<string, unknown>) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) return { data: null, error: { message: 'Please sign in again to verify Reward access.' } };
  try {
    const response = await fetch(GAMING_URL + '/functions/v1/reward-engine-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: GAMING_ANON_KEY, Authorization: 'Bearer ' + data.session.access_token },
      cache: 'no-store', body: JSON.stringify(body)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { data: result, error: { message: result?.error || 'Reward Engine request failed.' } };
    return { data: result, error: null };
  } catch { return { data: null, error: { message: 'Project 2 Reward Engine is currently unreachable.' } }; }
}

 
export async function wagerBonusRequest(body: Record<string, unknown>) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) return { data: null, error: { message: 'Please sign in again to access Wager Bonus.' } };
  try {
    const response = await fetch(GAMING_URL + '/functions/v1/wager-bonus-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: GAMING_ANON_KEY, Authorization: 'Bearer ' + data.session.access_token },
      cache: 'no-store',
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { data: result, error: { message: result?.error || 'Wager Bonus request failed.' } };
    return { data: result, error: null };
  } catch {
    return { data: null, error: { message: 'Project 2 Wager Bonus service is currently unreachable.' } };
  }
}
