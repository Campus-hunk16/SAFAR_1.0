import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

/**
 * Validates and replaces req.body with the parsed result.
 * Unknown fields are stripped (e.g. a sneaky `role: "admin"` is dropped).
 * Failures become a 400 VALIDATION_ERROR via the central error handler.
 */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    req.body = schema.parse(req.body ?? {});
    next();
  };
}
