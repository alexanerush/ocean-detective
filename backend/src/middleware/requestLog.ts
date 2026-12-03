import { requestContext } from '../infrastructure/context/requestContext';
import type { RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import { logger } from '../infrastructure/logging/logger';

export const requestLog: RequestHandler = (req, res, next) => {
  const requestId = randomUUID();
  const correlationId = requestId;

  const start = process.hrtime.bigint();

  res.locals.requestId = requestId;
  res.locals.correlationId = correlationId;

  res.setHeader('X-Request-ID', requestId);
  res.setHeader('X-Correlation-ID', correlationId);

  const requestLogger = logger.child({
    requestId,
    correlationId,
    method: req.method
  });

  res.locals.logger = requestLogger;

  res.on('finish', () => {
    const durationMs =
      Number(process.hrtime.bigint() - start) / 1e6;

    const details = {
      route: req.route?.path || 'unmatched',
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2))
    };

    if (res.statusCode >= 500) {
      requestLogger.error(details, 'HTTP request completed');
    } else if (res.statusCode >= 400) {
      requestLogger.warn(details, 'HTTP request completed');
    } else {
      requestLogger.info(details, 'HTTP request completed');
    }
  });

  requestContext.run({ correlationId }, () => next());
};
