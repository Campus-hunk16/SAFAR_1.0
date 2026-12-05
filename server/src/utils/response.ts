import type { Response } from 'express';

/** Sends the standard SAFAR success envelope: { success: true, data, meta? } */
export function sendSuccess<T>(res: Response, data: T, status = 200, meta?: Record<string, unknown>) {
  return res.status(status).json(meta ? { success: true, data, meta } : { success: true, data });
}
