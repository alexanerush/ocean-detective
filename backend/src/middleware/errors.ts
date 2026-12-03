import type { ErrorRequestHandler } from 'express';
import { logger } from '../infrastructure/logging/logger';

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  next
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const status =
    error instanceof HttpError
      ? error.status
      : error?.type === 'entity.parse.failed'
        ? 400
        : error?.type === 'entity.too.large'
          ? 413
          : 500;

  const code =
    error instanceof HttpError
      ? error.code
      : status === 500
        ? 'INTERNAL_ERROR'
        : 'INVALID_REQUEST';

  const message =
    error instanceof HttpError
      ? error.message
      : status === 400
        ? 'Invalid JSON'
        : status === 413
          ? 'Request too large'
          : 'Internal server error';

  const details = {
    requestId: res.locals.requestId,
    correlationId: res.locals.correlationId,
    statusCode: status,
    errorCode: code,
    errorType: error?.name || 'UnknownError'
  };

  if (status >= 500) {
    logger.error(details, 'Request processing failed');
  } else {
    logger.warn(details, 'Request rejected');
  }

  res.status(status).json({
    status: 'error',
    code,
    message,
    requestId: res.locals.requestId
  });
};
