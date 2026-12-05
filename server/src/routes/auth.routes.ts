import { Router, type RequestHandler } from 'express';
import * as auth from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  adminLoginSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validators.js';

/** `credentialLimiter` protects endpoints that accept passwords or emails from brute force. */
export function createAuthRouter(credentialLimiter: RequestHandler) {
  const router = Router();

  router.post('/register', credentialLimiter, validateBody(registerSchema), auth.register);
  router.post('/login', credentialLimiter, validateBody(loginSchema), auth.login);
  router.post('/admin-login', credentialLimiter, validateBody(adminLoginSchema), auth.adminLogin);
  router.post('/forgot-password', credentialLimiter, validateBody(forgotPasswordSchema), auth.forgotPassword);
  router.post('/reset-password', credentialLimiter, validateBody(resetPasswordSchema), auth.resetPassword);
  router.post('/refresh', auth.refresh);
  router.post('/logout', auth.logout);
  router.get('/me', requireAuth, auth.me);
  router.put('/password', requireAuth, credentialLimiter, validateBody(changePasswordSchema), auth.changePassword);

  return router;
}
