import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, refreshSession, setSessionExpiredHandler, tokenStore } from './api';

/** Fake backend: lets each test decide how /auth/refresh and other routes respond. */
function installFakeServer(opts: { refreshOk: boolean; refreshDelayMs?: number }) {
  const calls: { url: string; auth?: string }[] = [];
  const reply = (config: InternalAxiosRequestConfig, status: number, data: unknown) => {
    const response = { data, status, statusText: String(status), headers: {}, config };
    if (status >= 400) throw new AxiosError('fail', String(status), config, null, response);
    return response;
  };

  const adapter: AxiosAdapter = async (config) => {
    const auth = config.headers?.Authorization as string | undefined;
    calls.push({ url: config.url!, auth });
    if (config.url === '/auth/refresh') {
      await new Promise((r) => setTimeout(r, opts.refreshDelayMs ?? 5));
      if (!opts.refreshOk) {
        return reply(config, 401, { success: false, error: { code: 'INVALID_REFRESH_TOKEN', message: 'ended' } });
      }
      return reply(config, 200, { success: true, data: { accessToken: 'fresh-token', user: { id: 'u1' } } });
    }
    if (auth === 'Bearer fresh-token') return reply(config, 200, { success: true, data: { ok: true } });
    return reply(config, 401, { success: false, error: { code: 'TOKEN_EXPIRED', message: 'expired' } });
  };
  api.defaults.adapter = adapter;
  return calls;
}

afterEach(() => {
  tokenStore.set(null);
  setSessionExpiredHandler(null);
});

describe('api auto-refresh', () => {
  it('refreshes an expired token and retries the original request', async () => {
    const calls = installFakeServer({ refreshOk: true });
    tokenStore.set('stale-token');

    const res = await api.get('/trips');
    expect(res.data.data.ok).toBe(true);
    expect(tokenStore.get()).toBe('fresh-token');
    expect(calls.map((c) => c.url)).toEqual(['/trips', '/auth/refresh', '/trips']);
    expect(calls[2].auth).toBe('Bearer fresh-token');
  });

  it('shares ONE refresh call across concurrent requests (single-flight)', async () => {
    const calls = installFakeServer({ refreshOk: true, refreshDelayMs: 20 });
    tokenStore.set('stale-token');

    await Promise.all([api.get('/a'), api.get('/b'), api.get('/c'), refreshSession()]);
    expect(calls.filter((c) => c.url === '/auth/refresh')).toHaveLength(1);
  });

  it('signals session expiry when the refresh fails', async () => {
    const calls = installFakeServer({ refreshOk: false });
    tokenStore.set('stale-token');
    const onExpired = vi.fn();
    setSessionExpiredHandler(onExpired);

    await expect(api.get('/trips')).rejects.toBeInstanceOf(AxiosError);
    expect(onExpired).toHaveBeenCalledOnce();
    expect(tokenStore.get()).toBeNull();
    // One anonymous retry, then give up (no loop).
    expect(calls.map((c) => [c.url, c.auth ?? null])).toEqual([
      ['/trips', 'Bearer stale-token'],
      ['/auth/refresh', null],
      ['/trips', null],
    ]);
  });

  it('falls back to an anonymous request for public endpoints when the session has ended', async () => {
    const calls: string[] = [];
    api.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
      const auth = config.headers?.Authorization as string | undefined;
      calls.push(`${config.url} ${auth ? 'with-token' : 'anonymous'}`);
      const reply = (status: number, data: unknown) => {
        const response = { data, status, statusText: String(status), headers: {}, config };
        if (status >= 400) throw new AxiosError('fail', String(status), config, null, response);
        return response;
      };
      if (config.url === '/auth/refresh') return reply(401, { success: false, error: { code: 'INVALID_REFRESH_TOKEN', message: 'x' } });
      if (auth) return reply(401, { success: false, error: { code: 'INVALID_TOKEN', message: 'x' } });
      return reply(200, { success: true, data: ['public results'] });
    }) as AxiosAdapter;
    tokenStore.set('stale-token');

    const res = await api.get('/destinations');
    expect(res.data.data).toEqual(['public results']);
    expect(calls).toEqual(['/destinations with-token', '/auth/refresh anonymous', '/destinations anonymous']);
  });

  it('does not try to refresh for auth endpoints', async () => {
    const calls = installFakeServer({ refreshOk: true });
    await expect(api.post('/auth/login', {}, { skipAuthRefresh: true })).rejects.toBeInstanceOf(AxiosError);
    expect(calls.map((c) => c.url)).toEqual(['/auth/login']);
  });

  it('retries at most once', async () => {
    // Refresh "succeeds" but the server still rejects → must not loop forever.
    const calls = installFakeServer({ refreshOk: true });
    api.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
      calls.push({ url: config.url! });
      if (config.url === '/auth/refresh') {
        return { data: { success: true, data: { accessToken: 'x' } }, status: 200, statusText: 'OK', headers: {}, config };
      }
      throw new AxiosError('fail', '401', config, null, {
        data: { success: false, error: { code: 'INVALID_TOKEN', message: 'no' } },
        status: 401,
        statusText: '401',
        headers: {},
        config,
      });
    }) as AxiosAdapter;

    await expect(api.get('/trips')).rejects.toBeInstanceOf(AxiosError);
    expect(calls.map((c) => c.url)).toEqual(['/trips', '/auth/refresh', '/trips']);
  });
});
