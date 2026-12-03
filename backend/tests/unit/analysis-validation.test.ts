import { describe, it, expect } from 'vitest';

import {
  validateIdentifier,
  validateBandCount,
  validateStorageReference,
  validateInferenceSummary
} from '../../src/services/analysis/validation';

function validSummary() {
  return {
    valid_pixels: 65536,
    classes: Array.from({ length: 15 }, (_, i) => ({
      class_id: i + 1,
      pixel_count: i === 0 ? 536 : i === 6 ? 65000 : 0,
      mean_confidence: i === 0 ? 0.85 : i === 6 ? 0.92 : null
    }))
  };
}

describe('PostgreSQL identifier validation', () => {
  it.each([
    '1',
    '42',
    '999999',
    '9223372036854775807'
  ])('accepts valid identifier %s', value => {
    expect(validateIdentifier(value)).toBe(value);
  });

  it.each([
    '',
    '0',
    '-1',
    '01',
    '1.5',
    'abc',
    ' 42',
    '42 ',
    '1e3',
    '9223372036854775808',
    '99999999999999999999',
    '1 OR 1=1'
  ])('rejects invalid identifier %s', value => {
    expect(() => validateIdentifier(value)).toThrow(
      'Invalid identifier'
    );
  });
});

describe('Multispectral band validation', () => {
  it.each([11, '11'])(
    'accepts 11 MARIDA bands: %j',
    value => {
      expect(() => validateBandCount(value)).not.toThrow();
    }
  );

  it.each([
    0, 1, 3, 10, 12, -1,
    null, undefined, 'invalid', 11.5
  ])('rejects invalid band count %j', value => {
    expect(() => validateBandCount(value)).toThrow(
      'Exactly 11 MARIDA bands required'
    );
  });
});

describe('Storage reference validation', () => {
  const filename =
    '123e4567-e89b-12d3-a456-426614174000.tif';

  it('accepts an internal GeoTIFF filename', () => {
    expect(validateStorageReference(filename)).toBe(filename);
  });

  it.each([
    '',
    'image.tif',
    '../image.tif',
    '/etc/passwd',
    '../../private-uploads/image.tif',
    '123e4567-e89b-12d3-a456-426614174000.png',
    '123e4567-e89b-12d3-a456-426614174000.tif.exe',
    '123e4567-e89b-12d3-a456-426614174000.tif/../secret',
    '../123e4567-e89b-12d3-a456-426614174000.tif'
  ])('rejects unsafe storage reference %s', value => {
    expect(() => validateStorageReference(value)).toThrow(
      'Invalid storage reference'
    );
  });
});

describe('ML inference summary validation', () => {
  it('accepts a valid 15-class prediction', () => {
    const summary = validSummary();

    expect(validateInferenceSummary(summary)).toEqual(summary);
  });

  it.each([
    null,
    undefined,
    42,
    'invalid',
    {},
    { classes: null, valid_pixels: 1 },
    { classes: [], valid_pixels: 0 }
  ])('rejects malformed summary %j', value => {
    expect(() => validateInferenceSummary(value)).toThrow(
      'Invalid inference summary'
    );
  });

  it('rejects missing semantic classes', () => {
    const summary = validSummary();
    summary.classes.pop();

    expect(() => validateInferenceSummary(summary)).toThrow();
  });

  it('rejects additional semantic classes', () => {
    const summary = validSummary();
    summary.classes.push(summary.classes[0]);

    expect(() => validateInferenceSummary(summary)).toThrow();
  });

  it('rejects duplicate semantic class identifiers', () => {
    const summary = validSummary();
    summary.classes[1].class_id = 1;

    expect(() => validateInferenceSummary(summary)).toThrow();
  });

  it('rejects null detection entries', () => {
    const summary = validSummary();

    expect(() => validateInferenceSummary({
      ...summary,
      classes: [null, ...summary.classes.slice(1)]
    })).toThrow();
  });

  it('rejects primitive detection entries', () => {
    const summary = validSummary();

    expect(() => validateInferenceSummary({
      ...summary,
      classes: [42, ...summary.classes.slice(1)]
    })).toThrow();
  });

  it.each([0, -1, 16, 1.5, NaN])(
    'rejects invalid class identifier %j',
    value => {
      const summary = validSummary();
      summary.classes[0].class_id = value;

      expect(() => validateInferenceSummary(summary)).toThrow();
    }
  );

  it.each([
    -1,
    0.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1
  ])('rejects invalid pixel count %j', value => {
    const summary = validSummary();
    summary.classes[0].pixel_count = value;

    expect(() => validateInferenceSummary(summary)).toThrow();
  });

  it.each([
    -0.1,
    1.1,
    NaN,
    Infinity,
    null,
    '0.85'
  ])('rejects invalid confidence %j', value => {
    const summary = validSummary();

    const classes = summary.classes.map((item, index) =>
      index === 0
        ? { ...item, mean_confidence: value }
        : item
    );

    expect(() => validateInferenceSummary({
      ...summary,
      classes
    })).toThrow();
  });

  it.each([0, 1])(
    'accepts boundary confidence %j',
    value => {
      const summary = validSummary();
      summary.classes[0].mean_confidence = value;

      expect(() => validateInferenceSummary(summary)).not.toThrow();
    }
  );

  it('requires null confidence for absent classes', () => {
    const summary = validSummary();
    summary.classes[1].mean_confidence = 0.5;

    expect(() => validateInferenceSummary(summary)).toThrow();
  });

  it.each([
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    1048577
  ])('rejects invalid total pixel count %j', value => {
    const summary = validSummary();
    summary.valid_pixels = value;

    expect(() => validateInferenceSummary(summary)).toThrow();
  });

  it('rejects inconsistent pixel totals', () => {
    const summary = validSummary();
    summary.valid_pixels += 1;

    expect(() => validateInferenceSummary(summary)).toThrow();
  });

  it('accepts maximum supported raster size', () => {
    const summary = validSummary();

    summary.valid_pixels = 1024 * 1024;
    summary.classes[0].pixel_count =
      summary.valid_pixels - 65000;

    expect(() => validateInferenceSummary(summary)).not.toThrow();
  });
});
