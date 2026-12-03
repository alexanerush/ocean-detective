import { readCachedAnalysis, cacheCompletedAnalysis }
  from './analysisCache';
import { currentCorrelationId }
  from '../context/requestContext';
import { logger } from '../logging/logger';
import { findOwnedAnalysis }
  from '../../services/analysis/repository';

export async function getAnalysisResponse(
  userId: string,
  analysisId: string
): Promise<unknown> {
  const row = await findOwnedAnalysis(userId, analysisId);

  if (row.get('status') !== 'COMPLETED') {
    return row.toJSON();
  }

  const cached = await readCachedAnalysis(userId, analysisId);

  if (cached !== null) {
    logger.info({
      analysisId,
      correlationId: currentCorrelationId()
    }, 'Analysis cache hit');

    return cached;
  }

  const result = row.toJSON();

  await cacheCompletedAnalysis(userId, analysisId, result);

  logger.info({
    analysisId,
    correlationId: currentCorrelationId()
  }, 'Analysis cache miss');

  return result;
}
