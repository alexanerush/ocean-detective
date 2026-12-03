import { HttpError } from '../../middleware/errors';

export type DetectionSummary = {
  class_id: number;
  pixel_count: number;
  mean_confidence: number | null;
};

export type InferenceSummary = {
  classes: DetectionSummary[];
  valid_pixels: number;
};

export function validateIdentifier(value: string): string {
  if (
    !/^[1-9][0-9]{0,18}$/.test(value) ||
    BigInt(value) > 9223372036854775807n
  ) {
    throw new HttpError(
      400,
      'INVALID_ID',
      'Invalid identifier'
    );
  }

  return value;
}

export function validateBandCount(value: unknown): void {
  if (Number(value) !== 11) {
    throw new HttpError(
      422,
      'BANDS_REQUIRED',
      'Exactly 11 MARIDA bands required'
    );
  }
}

export function validateStorageReference(
  filename: string
): string {
  if (!/^[a-f0-9-]{36}\.tif$/.test(filename)) {
    throw new HttpError(
      500,
      'STORAGE_ERROR',
      'Invalid storage reference'
    );
  }

  return filename;
}

function isDetectionSummary(
  value: unknown
): value is DetectionSummary {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const s = value as DetectionSummary;

  if (
    !Number.isInteger(s.class_id) ||
    s.class_id < 1 ||
    s.class_id > 15 ||
    !Number.isSafeInteger(s.pixel_count) ||
    s.pixel_count < 0
  ) {
    return false;
  }

  if (s.pixel_count === 0) {
    return s.mean_confidence === null;
  }

  return (
    typeof s.mean_confidence === 'number' &&
    Number.isFinite(s.mean_confidence) &&
    s.mean_confidence >= 0 &&
    s.mean_confidence <= 1
  );
}

export function validateInferenceSummary(
  value: unknown
): InferenceSummary {
  const invalid = () =>
    new Error('Invalid inference summary');

  if (!value || typeof value !== 'object') {
    throw invalid();
  }

  const result = value as InferenceSummary;

  if (
    !Array.isArray(result.classes) ||
    result.classes.length !== 15 ||
    !result.classes.every(isDetectionSummary)
  ) {
    throw invalid();
  }

  if (
    new Set(
      result.classes.map(s => s.class_id)
    ).size !== 15
  ) {
    throw invalid();
  }

  if (
    !Number.isSafeInteger(result.valid_pixels) ||
    result.valid_pixels < 1 ||
    result.valid_pixels > 1024 * 1024
  ) {
    throw invalid();
  }

  const total = result.classes.reduce(
    (sum, s) => sum + s.pixel_count,
    0
  );

  if (total !== result.valid_pixels) {
    throw invalid();
  }

  return result;
}
