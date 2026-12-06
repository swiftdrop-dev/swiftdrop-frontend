import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';
import { closeSharedStreams } from './useEventStream';

/**
 * D25: access tokens last 1 hour. The session is renewed silently (POST /auth/refresh) when less than
 * RENEW_BEFORE_MS remain, both on a timer and before any API call. When renewal is refused (account deactivated,
 * role changed, session older than 7 days) the session ends and the user is sent to sign in again.
 */
export const TOKEN_KEY = 'swiftdrop_token';
export const USER_KEY = 'swiftdrop_user';
export const RENEW_BEFORE_MS = 10 * 60 * 1000;

type RefreshResponse = { token: string; id: string; name: string; email: string; role: string };

/** Expiry of a JWT in ms since the epoch, or null if it cannot be read. The signature is the server's business. */
export function tokenExpiry(token: string | null): number | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** Removes the stored session and closes live streams. */
export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  closeSharedStreams();
}

/** Ends the session and opens the sign-in page, coming back here afterwards. */
export function endSessionAndSignIn() {
  clearSession();
  const path = window.location.pathname;
  if (path !== '/login' && path !== '/register') {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    window.location.assign(`/login?return=${encodeURIComponent(returnTo)}`);
  }
}

let inFlight: Promise<string | null> | null = null;

/**
 * Renews the stored token once, however many callers ask at the same time. Resolves with the new token, or null
 * when there is no session or renewal was refused (then the session has been ended). A network failure keeps the
 * session: the token is still valid and the next call tries again.
 */
export function refreshSession(): Promise<string | null> {
  if (inFlight) return inFlight;
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return Promise.resolve(null);
  inFlight = axios
    .post<RefreshResponse>(`${API_BASE_URL}/auth/refresh`, null, { headers: { Authorization: `Bearer ${token}` } })
    .then((res) => {
      const { token: fresh, id, name, email, role } = res.data;
      localStorage.setItem(TOKEN_KEY, fresh);
      localStorage.setItem(USER_KEY, JSON.stringify({ id, name, email, role }));
      return fresh;
    })
    .catch((error: unknown) => {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 401 || status === 403) {
        endSessionAndSignIn();
        return null;
      }
      return token;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Renews the token first if it expires within RENEW_BEFORE_MS. An already expired token is left to the 401 path. */
export async function ensureFreshToken(now = Date.now()): Promise<void> {
  const exp = tokenExpiry(localStorage.getItem(TOKEN_KEY));
  if (exp !== null && exp > now && exp - now < RENEW_BEFORE_MS) {
    await refreshSession();
  }
}

/** Milliseconds until the stored token should be renewed (0 if now), or null without a readable token. */
export function msUntilRenewal(now = Date.now()): number | null {
  const exp = tokenExpiry(localStorage.getItem(TOKEN_KEY));
  if (exp === null || exp <= now) return null;
  return Math.max(0, exp - RENEW_BEFORE_MS - now);
}
