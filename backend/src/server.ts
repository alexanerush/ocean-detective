import { logger } from './infrastructure/logging/logger';
import { app } from './app';
import { db } from './db/connection';
import './db/models';
import { env } from './config/env';

async function start() {
  await db.authenticate();

  const server = app.listen(env.port, () => {
    logger.info(
      { port: env.port },
      'Ocean Detective backend started'
    );
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      logger.info({ signal }, 'Graceful shutdown initiated');

      server.close(() => {
        void db.close().then(() => process.exit(0)).catch(() => {
          logger.error('Database shutdown failed');
          process.exit(1);
        });
      });
    });
  }
}

start().catch(error => {
  logger.error(
    { errorType: error?.name },
    'Backend startup failed'
  );

  process.exit(1);
});
