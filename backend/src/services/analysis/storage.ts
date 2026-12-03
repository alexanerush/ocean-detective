import { mkdir, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { HttpError } from '../../middleware/errors';
import { projectRoot } from '../research';

export const analysisRoot = path.resolve(
  process.env.ANALYSIS_DIR ||
  path.join(projectRoot, 'private-analyses')
);

export const artifacts = [
  'rgb.png',
  'segmentation.png',
  'overlay.png',
  'confidence.png',
  'mask.tif',
  'confidence.tif',
  'analysis.json',
  'confidence-values.png'
];

export function createWorkspace() {
  const key = randomUUID();

  return {
    key,
    output: path.join(analysisRoot, key)
  };
}

export async function ensureAnalysisStorage() {
  await mkdir(analysisRoot, {
    recursive: true,
    mode: 0o700
  });
}

export async function removeWorkspace(output: string) {
  const relative = path.relative(analysisRoot, output);

  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(relative)
  ) {
    throw new Error('Invalid analysis workspace');
  }

  await rm(output, {
    recursive: true,
    force: true
  });
}

export function resolveArtifact(
  status: unknown,
  uri: string,
  name: string
): string {
  if (
    status !== 'COMPLETED' ||
    !artifacts.includes(name) ||
    !/^[a-f0-9-]{36}\/mask\.tif$/.test(uri)
  ) {
    throw new HttpError(
      404,
      'NOT_FOUND',
      'Artifact unavailable'
    );
  }

  return path.join(
    analysisRoot,
    path.dirname(uri),
    name
  );
}
