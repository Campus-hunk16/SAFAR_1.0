import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { AuthPayload } from '../types/auth';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Don't try to refresh the session if this request returns 401 (auth endpoints). */
    skipAuthRefresh?: boolean;
    /** Internal: request has already been retried after a refresh. */
    _retried?: boolean;
  }
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details?: Record<string, string[] | undefined> };
}

/**
 * Shared Axios instance.
 * - `withCredentials` sends the HTTP-only refresh cookie to /api/auth.
 * - The short-lived access token lives ONLY in this module's memory (never
 *   localStorage), so injected scripts can't steal a persistent copy.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api',
  withCredentials: true,
  timeout: 30000,
});

let accessToken: string | null = null;
export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token;
  },
};

let sessionExpiredHandler: (() => void) | null = null;
/** AuthContext registers here to be told when the session can't be renewed. */
export function setSessionExpiredHandler(fn: (() => void) | null) {
  sessionExpiredHandler = fn;
}

/**
 * Single-flight refresh: if several requests (or React StrictMode's double
 * effects) need a refresh at once, they all share ONE /auth/refresh call.
 * Without this, parallel refreshes would trip the server's reuse detection.
 */
let refreshPromise: Promise<AuthPayload> | null = null;
export function refreshSession(): Promise<AuthPayload> {
  refreshPromise ??= api
    .post<ApiSuccess<AuthPayload>>('/auth/refresh', undefined, { skipAuthRefresh: true })
    .then((res) => {
      tokenStore.set(res.data.data.accessToken);
      return res.data.data;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  // Auth endpoints (login/register/refresh/logout…) never need the access token.
  if (token && !config.skipAuthRefresh && !config.headers.Authorization && !config._retried) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const REFRESHABLE_CODES = new Set(['TOKEN_EXPIRED', 'INVALID_TOKEN', 'UNAUTHORIZED']);

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config as InternalAxiosRequestConfig | undefined;
    const code = error.response?.data?.error?.code ?? '';
    if (!config || error.response?.status !== 401 || config.skipAuthRefresh || config._retried || !REFRESHABLE_CODES.has(code)) {
      throw error;
    }

    try {
      await refreshSession();
    } catch {
      tokenStore.set(null);
      sessionExpiredHandler?.();
      // Session is gone. If we had sent a token, retry once anonymously so
      // public pages (Discover, destination details) still load; protected
      // endpoints simply return 401 again.
      if (config.headers.Authorization) {
        config._retried = true;
        delete config.headers.Authorization;
        return api(config);
      }
      throw error;
    }

    config._retried = true;
    config.headers.Authorization = `Bearer ${tokenStore.get()}`;
    return api(config);
  },
);

/** Extracts a user-friendly message from any API/network error. */
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError<ApiErrorBody>(err)) {
    if (err.response?.data?.error?.message) return err.response.data.error.message;
    if (!err.response) return 'Cannot reach the SAFAR server. Please check that the backend is running.';
  }
  return 'Something went wrong. Please try again.';
}

/** Per-field validation messages from a 400 VALIDATION_ERROR response. */
export function getFieldErrors(err: unknown): Record<string, string> {
  if (axios.isAxiosError<ApiErrorBody>(err) && err.response?.data?.error?.code === 'VALIDATION_ERROR') {
    const details = err.response.data.error.details ?? {};
    return Object.fromEntries(
      Object.entries(details)
        .filter(([, msgs]) => msgs?.length)
        .map(([field, msgs]) => [field, msgs![0]]),
    );
  }
  return {};
}
