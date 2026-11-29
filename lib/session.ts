'use client';

/**
 * Client-side session helpers.
 *
 * Every authenticated page used a bare fetch with `Authorization: Bearer <token>` read once
 * from localStorage. When that token expired (7-day lifetime) the API answered 401, but no
 * page looked at the status: the dashboard kept `data = null` and rendered its fallback
 * `plan = data?.plan || 'free'`, so a paying workspace showed "FREE PLAN" and a scan attempt
 * printed "Unauthorized" in the form. The session looked broken instead of looked expired.
 */

const TOKEN_KEY = 'ss_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  // Older builds stored the identity separately; clear it so the navbar cannot keep
  // showing an account that no longer authenticates.
  localStorage.removeItem('ss_user');
}

/** Sends the caller to the sign-in page, remembering where they were. */
export function redirectToLogin(reason: 'expired' | 'required' = 'expired') {
  if (typeof window === 'undefined') return;
  const path = window.location.pathname + window.location.search;
  if (path.startsWith('/login')) return;
  const next = encodeURIComponent(path);
  window.location.href = `/login?${reason === 'expired' ? 'expired=1' : 'auth=1'}&next=${next}`;
}

/**
 * Fetch with the session token attached. A 401 means the token is no longer accepted
 * (expired, rotated secret, or the account is gone), so the session is cleared and the
 * visitor is asked to sign in again instead of being shown empty data as if it were real.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(input, { ...init, headers, cache: 'no-store' });
  if (res.status === 401) {
    clearSession();
    redirectToLogin('expired');
  }
  return res;
}
