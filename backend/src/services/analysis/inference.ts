import { requestInference } from '../../infrastructure/messaging/inferenceClient';
import { currentCorrelationId } from '../../infrastructure/context/requestContext';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { env } from '../../config/env';
import { HttpError } from '../../middleware/errors';
import { projectRoot } from '../research';

import {
  validateInferenceSummary,
  type InferenceSummary
} from './validation';

const execute = promisify(execFile);

export async function executeInference(
  inputPath: string,
  outputPath: string
): Promise<InferenceSummary> {
  try {
    if (process.env.RABBITMQ_URL) {
      await requestInference(
        path.basename(inputPath),
        path.basename(outputPath),
        currentCorrelationId()
      );
    } else await execute(
      env.python,
      [
        path.join(
          projectRoot,
          'ml/scripts/predict_multiclass.py'
        ),
        inputPath,
        outputPath,
        '--confirm-marida'
      ],
      {
        timeout: 60000,
        killSignal: 'SIGKILL',
        maxBuffer: 65536
      }
    );
  } catch {
    throw new HttpError(
      422,
      'INFERENCE_FAILED',
      'Inference failed or exceeded 60 seconds'
    );
  }

  const raw = await readFile(
    path.join(outputPath, 'analysis.json'),
    'utf8'
  );

  return validateInferenceSummary(JSON.parse(raw));
}
