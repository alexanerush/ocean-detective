import type { Model } from 'sequelize';

import {
  Analysis,
  SatelliteImage,
  MlModel,
  ObjectClass,
  Detection
} from '../../db/models';

import { db } from '../../db/connection';
import { HttpError } from '../../middleware/errors';

import {
  validateIdentifier,
  type DetectionSummary
} from './validation';

export async function findOwnedImage(
  userId: string,
  imageId: string
) {
  const row = await SatelliteImage.findOne({
    where: {
      image_id: validateIdentifier(imageId),
      user_id: userId
    }
  });

  if (!row) {
    throw new HttpError(
      404,
      'NOT_FOUND',
      'Image not found'
    );
  }

  return row;
}

export async function findOwnedAnalysis(
  userId: string,
  analysisId: string
) {
  const row = await Analysis.findByPk(
    validateIdentifier(analysisId)
  );

  if (!row) {
    throw new HttpError(
      404,
      'NOT_FOUND',
      'Analysis not found'
    );
  }

  await findOwnedImage(
    userId,
    String(row.get('image_id'))
  );

  return row;
}

export async function findImageAnalyses(
  userId: string,
  imageId: string
) {
  await findOwnedImage(userId, imageId);

  return Analysis.findAll({
    where: { image_id: imageId },
    attributes: [
      'analysis_id',
      'status',
      'submitted_at',
      'completed_at'
    ],
    order: [['analysis_id', 'DESC']],
    limit: 100
  });
}

export async function loadModelCatalog() {
  const model = await MlModel.findOne({
    where: {
      model_name: 'Multispectral Random Forest',
      version: '1.0'
    }
  });

  const classes = await ObjectClass.findAll();

  const classMap = new Map(
    classes.map(row => [
      Number(row.get('class_code')),
      row.get('class_id')
    ])
  );

  const completeCatalog =
    classes.length === 15 &&
    classMap.size === 15 &&
    Array.from(
      { length: 15 },
      (_, i) => i + 1
    ).every(code => classMap.has(code));

  if (!model || !completeCatalog) {
    throw new HttpError(
      503,
      'CATALOG_REQUIRED',
      'Apply model catalog migration'
    );
  }

  return {
    modelId: model.get('model_id'),
    classMap
  };
}

export async function createRunningAnalysis(
  imageId: string,
  modelId: unknown
) {
  return Analysis.create({
    image_id: imageId,
    model_id: modelId,
    status: 'RUNNING'
  });
}

export async function completeAnalysis(
  row: Model,
  summaries: DetectionSummary[],
  classMap: Map<number, unknown>,
  workspaceKey: string
) {
  const analysisId = row.get('analysis_id');

  const detections = summaries.map(summary => {
    const classId = classMap.get(summary.class_id);

    if (classId === undefined) {
      throw new Error('Unknown semantic class');
    }

    return {
      analysis_id: analysisId,
      class_id: classId,
      pixel_count: summary.pixel_count,
      mean_confidence: summary.mean_confidence
    };
  });

  await db.transaction(async transaction => {
    await Detection.bulkCreate(
      detections,
      { transaction }
    );

    const [updated] = await Analysis.update(
      {
        status: 'COMPLETED',
        completed_at: new Date(),
        mask_storage_uri: workspaceKey + '/mask.tif'
      },
      {
        where: {
          analysis_id: analysisId,
          status: 'RUNNING'
        },
        transaction
      }
    );

    if (updated !== 1) {
      throw new Error('Invalid analysis state transition');
    }
  });

  return {
    analysis_id: String(analysisId),
    status: 'COMPLETED'
  };
}

export async function failAnalysis(row: Model) {
  const [updated] = await Analysis.update(
    {
      status: 'FAILED',
      completed_at: new Date(),
      error_message: 'Analysis failed'
    },
    {
      where: {
        analysis_id: row.get('analysis_id'),
        status: 'RUNNING'
      }
    }
  );

  return updated === 1;
}
