import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './api-client';
import { ensureFreshToken, msUntilRenewal, refreshSession, tokenExpiry, TOKEN_KEY, USER_KEY } from './session';

// D25: 1-hour tokens renewed silently; a refused renewal sends the user to sign in.
const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (expInMs: number, extra: object = {}) =>
  `${b64url({ alg: 'HS384' })}.${b64url({ sub: 'u-1', exp: Math.floor((Date.now() + expInMs) / 1000), ...extra })}.sig`;

const assign = vi.fn();

beforeEach(() => {
  localStorage.clear();
  assign.mockReset();
  vi.stubGlobal('location', { ...window.location, pathname: '/customer/parcels', search: '?page=2', assign });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function refreshAnswers(token: string) {
  return vi.spyOn(axios, 'post').mockResolvedValue({ data: { token, id: 'u-1', name: 'Nimal', email: 'n@x.lk', role: 'customer' } });
}

describe('silent token renewal (D25)', () => {
  it('reads the expiry and schedules renewal 10 minutes before it', () => {
    const t = jwt(60 * 60_000);
    expect(tokenExpiry(t)).toBeGreaterThan(Date.now());
    expect(tokenExpiry('not-a-jwt')).toBeNull();
    localStorage.setItem(TOKEN_KEY, t);
    expect(msUntilRenewal()).toBeGreaterThan(49 * 60_000);
    expect(msUntilRenewal()).toBeLessThanOrEqual(50 * 60_000);
  });

  it('renews a token with less than 10 minutes left and stores the new token and user', async () => {
    localStorage.setItem(TOKEN_KEY, jwt(5 * 60_000));
    const fresh = jwt(60 * 60_000, { n: 2 });
    const post = refreshAnswers(fresh);
    await ensureFreshToken();
    expect(post).toHaveBeenCalledWith('/api/v1/auth/refresh', null, { headers: { Authorization: expect.stringMatching(/^Bearer /) } });
    expect(localStorage.getItem(TOKEN_KEY)).toBe(fresh);
    expect(JSON.parse(localStorage.getItem(USER_KEY)!)).toMatchObject({ id: 'u-1', role: 'customer' });
  });

  it('leaves a token with plenty of time alone', async () => {
    localStorage.setItem(TOKEN_KEY, jwt(50 * 60_000));
    const post = refreshAnswers('x');
    await ensureFreshToken();
    expect(post).not.toHaveBeenCalled();
  });

  it('asks the server once when several requests need a renewal at the same time', async () => {
    localStorage.setItem(TOKEN_KEY, jwt(60_000));
    const post = refreshAnswers(jwt(60 * 60_000));
    await Promise.all([ensureFreshToken(), ensureFreshToken(), refreshSession()]);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('API calls go out with the renewed token', async () => {
    localStorage.setItem(TOKEN_KEY, jwt(2 * 60_000));
    const fresh = jwt(60 * 60_000, { n: 3 });
    refreshAnswers(fresh);
    let sent = '';
    await apiClient.get('/parcels/customer/me', {
      adapter: async (config) => {
        sent = String(config.headers.Authorization);
        return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
      },
    });
    expect(sent).toBe(`Bearer ${fresh}`);
  });

  it('a refused renewal ends the session and opens sign-in, returning to the same page', async () => {
    localStorage.setItem(TOKEN_KEY, jwt(60_000));
    localStorage.setItem(USER_KEY, '{"id":"u-1"}');
    vi.spyOn(axios, 'post').mockRejectedValue(Object.assign(new Error('401'), { isAxiosError: true, response: { status: 401 } }));
    expect(await refreshSession()).toBeNull();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(USER_KEY)).toBeNull();
    expect(assign).toHaveBeenCalledWith(`/login?return=${encodeURIComponent('/customer/parcels?page=2')}`);
  });

  it('a network failure keeps the session; the still-valid token is used and renewal is tried again later', async () => {
    const t = jwt(60_000);
    localStorage.setItem(TOKEN_KEY, t);
    vi.spyOn(axios, 'post').mockRejectedValue(Object.assign(new Error('Network Error'), { isAxiosError: true }));
    expect(await refreshSession()).toBe(t);
    expect(localStorage.getItem(TOKEN_KEY)).toBe(t);
    expect(assign).not.toHaveBeenCalled();
  });

  it('a revoked token (401 from the API) ends the session and opens sign-in', async () => {
    localStorage.setItem(TOKEN_KEY, jwt(50 * 60_000));
    await expect(apiClient.get('/parcels/customer/me', {
      adapter: async (config) => Promise.reject(Object.assign(new Error('401'), { isAxiosError: true, config, response: { status: 401, config } })),
    })).rejects.toBeTruthy();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(assign).toHaveBeenCalledWith(expect.stringMatching(/^\/login\?return=/));
  });
});
