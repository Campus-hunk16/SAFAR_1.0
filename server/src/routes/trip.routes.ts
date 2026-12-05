import { Router, type RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendSuccess } from '../utils/response.js';
import { createTripSchema, tripIdSchema, tripListQuerySchema, updateTripSchema } from '../validators/trip.validators.js';
import { aiItinerarySchema } from '../services/ai/itinerary.schema.js';
import * as trips from '../services/trip.service.js';
import * as itineraries from '../services/itinerary.service.js';
import * as budget from '../services/budget.service.js';
import * as packing from '../services/packing.service.js';
import { z } from 'zod';
import {
  EXPENSE_CATEGORIES,
  allocationSchema,
  createExpenseSchema,
  expenseIdSchema,
  updateExpenseSchema,
} from '../validators/budget.validators.js';
import { createPackingItemSchema, packingIdSchema, updatePackingItemSchema } from '../validators/packing.validators.js';

/** All trip routes act only on the signed-in user's own trips (others → 404). */
export function createTripRouter(aiLimiter: RequestHandler) {
  const router = Router();
  router.use(requireAuth);

  router.post('/', validateBody(createTripSchema), async (req, res) => {
    sendSuccess(res, await trips.createTrip(req.user!.id, req.body), 201);
  });

  router.get('/', async (req, res) => {
    const { items, meta } = await trips.listTrips(req.user!.id, tripListQuerySchema.parse(req.query));
    sendSuccess(res, items, 200, meta);
  });

  router.get('/:id', async (req, res) => {
    sendSuccess(res, await trips.getTrip(req.user!.id, tripIdSchema.parse(req.params.id)));
  });

  router.put('/:id', validateBody(updateTripSchema), async (req, res) => {
    sendSuccess(res, await trips.updateTrip(req.user!.id, tripIdSchema.parse(req.params.id), req.body));
  });

  router.delete('/:id', async (req, res) => {
    await trips.deleteTrip(req.user!.id, tripIdSchema.parse(req.params.id));
    sendSuccess(res, { message: 'Trip deleted' });
  });

  // Itinerary
  router.post('/:id/itinerary/generate', aiLimiter, async (req, res) => {
    sendSuccess(res, await itineraries.generateItinerary(req.user!.id, tripIdSchema.parse(req.params.id)), 201);
  });

  router.get('/:id/itinerary', async (req, res) => {
    sendSuccess(res, await itineraries.getItinerary(req.user!.id, tripIdSchema.parse(req.params.id)));
  });

  router.put('/:id/itinerary', validateBody(aiItinerarySchema), async (req, res) => {
    sendSuccess(res, await itineraries.updateItinerary(req.user!.id, tripIdSchema.parse(req.params.id), req.body));
  });

  // Budget & expenses
  router.get('/:id/budget', async (req, res) => {
    sendSuccess(res, await budget.getBudget(req.user!.id, tripIdSchema.parse(req.params.id)));
  });

  router.put('/:id/budget', validateBody(allocationSchema), async (req, res) => {
    sendSuccess(res, await budget.updateAllocation(req.user!.id, tripIdSchema.parse(req.params.id), req.body));
  });

  router.get('/:id/expenses', async (req, res) => {
    const category = z.enum(EXPENSE_CATEGORIES).optional().parse(req.query.category);
    sendSuccess(res, await budget.listExpenses(req.user!.id, tripIdSchema.parse(req.params.id), category));
  });

  router.post('/:id/expenses', validateBody(createExpenseSchema), async (req, res) => {
    sendSuccess(res, await budget.createExpense(req.user!.id, tripIdSchema.parse(req.params.id), req.body), 201);
  });

  // Packing
  router.get('/:id/packing', async (req, res) => {
    sendSuccess(res, await packing.listPacking(req.user!.id, tripIdSchema.parse(req.params.id)));
  });

  router.post('/:id/packing', validateBody(createPackingItemSchema), async (req, res) => {
    sendSuccess(res, await packing.addPackingItem(req.user!.id, tripIdSchema.parse(req.params.id), req.body), 201);
  });

  router.post('/:id/packing/generate', aiLimiter, async (req, res) => {
    sendSuccess(res, await packing.generatePacking(req.user!.id, tripIdSchema.parse(req.params.id)), 201);
  });

  return router;
}

/** /expenses/:id — ownership is checked through the parent trip. */
export function createExpenseRouter() {
  const router = Router();
  router.use(requireAuth);
  router.put('/:id', validateBody(updateExpenseSchema), async (req, res) => {
    sendSuccess(res, await budget.updateExpense(req.user!.id, expenseIdSchema.parse(req.params.id), req.body));
  });
  router.delete('/:id', async (req, res) => {
    await budget.deleteExpense(req.user!.id, expenseIdSchema.parse(req.params.id));
    sendSuccess(res, { message: 'Expense deleted' });
  });
  return router;
}

/** /packing/:id — ownership is checked through the parent trip. */
export function createPackingRouter() {
  const router = Router();
  router.use(requireAuth);
  router.put('/:id', validateBody(updatePackingItemSchema), async (req, res) => {
    sendSuccess(res, await packing.updatePackingItem(req.user!.id, packingIdSchema.parse(req.params.id), req.body));
  });
  router.delete('/:id', async (req, res) => {
    await packing.deletePackingItem(req.user!.id, packingIdSchema.parse(req.params.id));
    sendSuccess(res, { message: 'Item removed' });
  });
  return router;
}
