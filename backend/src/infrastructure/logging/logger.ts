import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',

  base: {
    service: 'ocean-detective-api',
    environment: process.env.NODE_ENV || 'development'
  },

  timestamp: pino.stdTimeFunctions.isoTime,

  redact: {
    paths: [
      'password',
      'password_hash',
      'token',
      'authorization',
      'cookie',
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.password',
      'res.headers["set-cookie"]'
    ],
    censor: '[REDACTED]'
  }
});
