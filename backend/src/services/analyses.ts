import path from 'node:path';
import type { Model } from 'sequelize';

import { HttpError } from '../middleware/errors';
import { logger } from '../infrastructure/logging/logger';
import { storageRoot } from './uploads';

import {
  validateBandCount,
  validateStorageReference
} from './analysis/validation';

import { executeInference } from './analysis/inference';

import {
  createWorkspace,
  ensureAnalysisStorage,
  removeWorkspace,
  resolveArtifact
} from './analysis/storage';

import {
  findOwnedImage,
  loadModelCatalog,
  createRunningAnalysis,
  completeAnalysis,
  failAnalysis
} from './analysis/repository';

export {
  findOwnedAnalysis as ownedAnalysis,
  findImageAnalyses as listAnalyses
} from './analysis/repository';

export { artifacts } from './analysis/storage';

export function artifactPath(row: Model, name: string) {
  return resolveArtifact(
    row.get('status'),
    String(row.get('mask_storage_uri')),
    name
  );
}

let busy = false;

export async function runAnalysis(
  userId: string,
  imageId: string
) {
  if (busy) {
    throw new HttpError(
      429,
      'ANALYSIS_BUSY',
      'Another analysis is running'
    );
  }

  busy = true;

  let row: Model | undefined;
  let workspace: ReturnType<typeof createWorkspace> | undefined;

  try {
    workspace = createWorkspace();

    const image = await findOwnedImage(userId, imageId);

    validateBandCount(image.get('band_count'));

    const filename = validateStorageReference(
      String(image.get('storage_uri'))
    );

    const catalog = await loadModelCatalog();

    await ensureAnalysisStorage();

    row = await createRunningAnalysis(
      imageId,
      catalog.modelId
    );

    const result = await executeInference(
      path.join(storageRoot, filename),
      workspace.output
    );

    return await completeAnalysis(
      row,
      result.classes,
      catalog.classMap,
      workspace.key
    );
  } catch (error) {
    if (row && workspace) {
      try {
        const failed = await failAnalysis(row);

        if (failed) {
          await removeWorkspace(workspace.output);
        }
      } catch {
        logger.error(
          {
            analysisId: String(row.get('analysis_id'))
          },
          'Analysis failure recovery unsuccessful'
        );
      }
    }

    throw error;
  } finally {
    busy = false;
  }
}
