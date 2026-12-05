import { Router } from 'express';
import { sendSuccess } from '../utils/response.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { destinationQuerySchema, idOrSlugSchema, uuidParamSchema } from '../validators/destination.validators.js';
import * as destinations from '../services/destination.service.js';

/**
 * Destination catalogue. Browsing is public (signed-in users also get
 * `isFavorite`); favourites require authentication and only touch the
 * caller's own rows.
 */
export const destinationRouter = Router();

destinationRouter.get('/', optionalAuth, async (req, res) => {
  const query = destinationQuerySchema.parse(req.query);
  const { items, meta } = await destinations.listDestinations(query, req.user?.id);
  sendSuccess(res, items, 200, meta);
});

destinationRouter.get('/facets', async (_req, res) => {
  sendSuccess(res, await destinations.getFacets());
});

// Favourites — declared before "/:idOrSlug" so "favorites" isn't read as a slug.
destinationRouter.get('/favorites', requireAuth, async (req, res) => {
  sendSuccess(res, await destinations.listFavorites(req.user!.id));
});

destinationRouter.post('/favorites/:id', requireAuth, async (req, res) => {
  const id = uuidParamSchema.parse(req.params.id);
  sendSuccess(res, await destinations.addFavorite(req.user!.id, id), 201);
});

destinationRouter.delete('/favorites/:id', requireAuth, async (req, res) => {
  const id = uuidParamSchema.parse(req.params.id);
  sendSuccess(res, await destinations.removeFavorite(req.user!.id, id));
});

destinationRouter.get('/:idOrSlug', optionalAuth, async (req, res) => {
  const idOrSlug = idOrSlugSchema.parse(req.params.idOrSlug);
  sendSuccess(res, await destinations.getDestination(idOrSlug, req.user?.id));
});

export const categoryRouter = Router();

categoryRouter.get('/', async (_req, res) => {
  sendSuccess(res, await destinations.listCategories());
});
