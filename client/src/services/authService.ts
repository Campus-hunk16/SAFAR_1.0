import { api, tokenStore, type ApiSuccess } from './api';
import type { AuthPayload, MeResponse } from '../types/auth';

const noRefresh = { skipAuthRefresh: true };

export async function login(email: string, password: string): Promise<AuthPayload> {
  const res = await api.post<ApiSuccess<AuthPayload>>('/auth/login', { email, password }, noRefresh);
  tokenStore.set(res.data.data.accessToken);
  return res.data.data;
}

/** Admin login page: administrators sign in with their admin username. */
export async function adminLogin(username: string, password: string): Promise<AuthPayload> {
  const res = await api.post<ApiSuccess<AuthPayload>>('/auth/admin-login', { username, password }, noRefresh);
  tokenStore.set(res.data.data.accessToken);
  return res.data.data;
}

export async function register(fullName: string, email: string, password: string): Promise<AuthPayload> {
  const res = await api.post<ApiSuccess<AuthPayload>>('/auth/register', { fullName, email, password }, noRefresh);
  tokenStore.set(res.data.data.accessToken);
  return res.data.data;
}

export async function logout(): Promise<void> {
  try {
    await api.post('/auth/logout', undefined, noRefresh);
  } finally {
    tokenStore.set(null);
  }
}

export async function fetchMe(): Promise<MeResponse> {
  const res = await api.get<ApiSuccess<MeResponse>>('/auth/me');
  return res.data.data;
}

export async function requestPasswordReset(email: string): Promise<string> {
  const res = await api.post<ApiSuccess<{ message: string }>>('/auth/forgot-password', { email }, noRefresh);
  return res.data.data.message;
}

export async function resetPassword(token: string, password: string): Promise<string> {
  const res = await api.post<ApiSuccess<{ message: string }>>('/auth/reset-password', { token, password }, noRefresh);
  return res.data.data.message;
}
