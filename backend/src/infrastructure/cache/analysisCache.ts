import { createClient } from 'redis';
import { logger } from '../logging/logger';

const TTL = 300;

function makeClient(url: string) {
  return createClient({
    url,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 2000,
      reconnectStrategy: false
    }
  });
}

type Client = ReturnType<typeof makeClient>;

let client: Client | undefined;
let connecting: Promise<Client> | undefined;

async function getClient(): Promise<Client> {
  if (client?.isReady) return client;
  if (connecting) return connecting;

  const url = process.env.REDIS_URL;
  if (!url) throw new Error('REDIS_URL is required');

  const next = makeClient(url);

  next.on('error', () => {
    logger.warn('Redis connection error');
  });

  const pending = next.connect().then(() => {
    client = next;
    return next;
  });

  connecting = pending;

  try {
    return await pending;
  } finally {
    connecting = undefined;
  }
}

function key(userId: string, analysisId: string): string {
  return `ocean:analysis:v1:${userId}:${analysisId}`;
}

export async function readCachedAnalysis(
  userId: string,
  analysisId: string
): Promise<unknown | null> {
  if (!process.env.REDIS_URL) return null;

  try {
    const redis = await getClient();
    const value = await redis.get(key(userId, analysisId));

    return value ? JSON.parse(value) : null;
  } catch {
    logger.warn('Analysis cache read failed');
    return null;
  }
}

export async function cacheCompletedAnalysis(
  userId: string,
  analysisId: string,
  value: unknown
): Promise<void> {
  if (!process.env.REDIS_URL) return;

  try {
    const redis = await getClient();

    await redis.set(
      key(userId, analysisId),
      JSON.stringify(value),
      { EX: TTL }
    );
  } catch {
    logger.warn('Analysis cache write failed');
  }
}
