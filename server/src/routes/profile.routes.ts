import { Router } from 'express';
import * as profile from '../controllers/profile.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  onboardingSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from '../validators/profile.validators.js';

const router = Router();

// Every profile route acts on the signed-in user only — there is no :id,
// so one user can never read or change another user's profile.
router.use(requireAuth);
router.get('/', profile.getProfile);
router.put('/', validateBody(updateProfileSchema), profile.updateProfile);
router.put('/preferences', validateBody(updatePreferencesSchema), profile.updatePreferences);
router.post('/onboarding', validateBody(onboardingSchema), profile.completeOnboarding);

export default router;
