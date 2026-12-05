import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { createApiRouter, type ApiOptions } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const isTest = env.NODE_ENV === 'test';

/** Builds the Express app (separate from listen() so Supertest can use it). */
export function createApp(overrides: Partial<ApiOptions> = {}) {
  const options: ApiOptions = {
    // Tests make many requests from one IP; they opt back in to strict limits explicitly.
    authRateLimit: isTest ? 10_000 : 20,
    apiRateLimit: isTest ? 100_000 : 1000,
    aiRateLimit: isTest ? 10_000 : 15,
    chatRateLimit: isTest ? 10_000 : 40,
    feedbackRateLimit: isTest ? 10_000 : 10,
    communityRateLimit: isTest ? 10_000 : 30,
    ...overrides,
  };

  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL, // only the SAFAR frontend may call the API
      credentials: true, // allow the HTTP-only refresh cookie
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api', createApiRouter(options));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
