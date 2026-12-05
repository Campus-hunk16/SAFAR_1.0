import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/response.js';
import { getCurrentUser } from '../services/auth.service.js';
import * as profileService from '../services/profile.service.js';

export async function getProfile(req: Request, res: Response) {
  sendSuccess(res, await getCurrentUser(req.user!.id));
}

export async function updateProfile(req: Request, res: Response) {
  sendSuccess(res, await profileService.updateProfile(req.user!.id, req.body));
}

export async function updatePreferences(req: Request, res: Response) {
  sendSuccess(res, await profileService.updatePreferences(req.user!.id, req.body));
}

export async function completeOnboarding(req: Request, res: Response) {
  sendSuccess(res, await profileService.completeOnboarding(req.user!.id, req.body));
}
