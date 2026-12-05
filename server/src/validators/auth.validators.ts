import { z } from 'zod';
import { emailSchema, passwordSchema } from './common.js';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name').max(120),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(200),
});

/** Admin login page: administrators sign in with their admin username instead of an email. */
export const USERNAME_RE = /^[a-z0-9_.-]{3,40}$/;
export const adminLoginSchema = z.object({
  username: z.string().trim().toLowerCase().regex(USERNAME_RE, 'Enter your admin username'),
  password: z.string().min(1, 'Password is required').max(200),
});
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(200),
  newPassword: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
