import type { CookieOptions, Request, Response } from 'express';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/response.js';
import { REFRESH_TOKEN_TTL_MS } from '../utils/tokens.js';
import * as authService from '../services/auth.service.js';

export const REFRESH_COOKIE = 'safar_rt';

/** HTTP-only: JS can't read it. SameSite=Strict + path limit: only sent to /api/auth. */
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'strict',
  path: '/api/auth',
};

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, { ...cookieOptions, maxAge: REFRESH_TOKEN_TTL_MS });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
}

function readRefreshCookie(req: Request): string | undefined {
  const value = req.cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' ? value : undefined;
}

export async function register(req: Request, res: Response) {
  const result = await authService.register(req.body, req.get('user-agent'));
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, { user: result.user, accessToken: result.accessToken }, 201);
}

export async function login(req: Request, res: Response) {
  const result = await authService.login(req.body, req.get('user-agent'));
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, { user: result.user, accessToken: result.accessToken });
}

export async function adminLogin(req: Request, res: Response) {
  const result = await authService.adminLogin(req.body, req.get('user-agent'));
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, { user: result.user, accessToken: result.accessToken });
}

export async function refresh(req: Request, res: Response) {
  try {
    const result = await authService.refresh(readRefreshCookie(req), req.get('user-agent'));
    setRefreshCookie(res, result.refreshToken);
    sendSuccess(res, { user: result.user, accessToken: result.accessToken });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  await authService.logout(readRefreshCookie(req));
  clearRefreshCookie(res);
  sendSuccess(res, { message: 'Logged out' });
}

export async function forgotPassword(req: Request, res: Response) {
  await authService.forgotPassword(req.body.email);
  sendSuccess(res, {
    message: 'If an account exists for this email, a password reset link has been sent.',
  });
}

export async function resetPassword(req: Request, res: Response) {
  await authService.resetPassword(req.body.token, req.body.password);
  clearRefreshCookie(res);
  sendSuccess(res, { message: 'Your password has been reset. Please log in with your new password.' });
}

export async function changePassword(req: Request, res: Response) {
  await authService.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword, readRefreshCookie(req));
  sendSuccess(res, { message: 'Password changed. Other devices have been signed out.' });
}

export async function me(req: Request, res: Response) {
  sendSuccess(res, await authService.getCurrentUser(req.user!.id));
}
