import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDatabase, pool } from './database/pool.js';

async function start() {
  const app = createApp();
  const server = app.listen(env.PORT, async () => {
    console.log(`SAFAR API listening on http://localhost:${env.PORT}/api`);
    console.log(`Database: ${await checkDatabase()}`);
    console.log(`Gemini: ${env.GEMINI_API_KEY ? 'configured' : 'not configured'}`);
  });

  const shutdown = () => {
    server.close(() => {
      void pool?.end().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void start();
