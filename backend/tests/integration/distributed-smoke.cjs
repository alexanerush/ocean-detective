const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const base = process.env.TEST_API_URL ||
  'http://localhost:3001/api';

const origin = 'http://localhost:5173';
let cookie = '';
let passed = 0;

async function request(endpoint, options = {}, expected = 200) {
  const headers = {
    Origin: origin,
    ...options.headers
  };

  if (cookie) headers.Cookie = cookie;

  const response = await fetch(base + endpoint, {
    ...options,
    headers,
    signal: AbortSignal.timeout(100000)
  });

  const text = await response.text();

  assert.equal(
    response.status,
    expected,
    `${endpoint}: ${text.slice(0, 500)}`
  );

  const session = response.headers.get('set-cookie');

  if (session) cookie = session.split(';')[0];

  return {
    data: text ? JSON.parse(text) : null,
    correlationId: response.headers.get('x-correlation-id')
  };
}

function check(message) {
  passed++;
  console.log(`PASS ${passed}: ${message}`);
}

async function main() {
  const health = await request('/health');
  assert.equal(health.data.database, 'connected');
  check('API and PostgreSQL connectivity');

  const credentials = {
    email: `integration-${randomUUID()}@example.com`,
    password: randomUUID() + '!Aa9'
  };

  await request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials)
  }, 201);

  assert.ok(cookie);
  check('Registration and authentication');

  const filename = 'S2_14-12-20_18QYF_0.tif';

  const file = await fs.readFile(
    path.resolve(__dirname, '../../../data', filename)
  );

  const form = new FormData();

  form.append(
    'image',
    new Blob([file], { type: 'image/tiff' }),
    filename
  );

  const uploaded = await request('/images', {
    method: 'POST',
    body: form
  }, 201);

  const imageId = String(uploaded.data.image.image_id);

  assert.equal(Number(uploaded.data.image.band_count), 11);
  check('Real multispectral GeoTIFF upload');

  const analysis = await request('/analyses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageId,
      confirmed: true
    })
  }, 201);

  assert.equal(analysis.data.status, 'COMPLETED');
  assert.ok(analysis.correlationId);

  const analysisId = String(analysis.data.analysis_id);

  check('Distributed ML inference completed');

  console.log('INFERENCE_CORRELATION_ID=' +
    analysis.correlationId);

  const first = await request(`/analyses/${analysisId}`);
  const second = await request(`/analyses/${analysisId}`);

  assert.equal(first.data.status, 'COMPLETED');
  assert.deepEqual(first.data, second.data);

  check('Repeated analysis retrieval returns identical data');

  const artifact = await request(
    `/analyses/${analysisId}/files/analysis.json`
  );

  assert.equal(artifact.data.classes.length, 15);

  const total = artifact.data.classes.reduce(
    (sum, item) => sum + item.pixel_count, 0
  );

  assert.equal(total, artifact.data.valid_pixels);
  check('Inference artifact and pixel consistency');

  const files = [
    'rgb.png',
    'segmentation.png',
    'overlay.png',
    'confidence.png',
    'mask.tif',
    'confidence.tif',
    'confidence-values.png'
  ];

  for (const name of files) {
    const response = await fetch(
      `${base}/analyses/${analysisId}/files/${name}`,
      { headers: { Cookie: cookie } }
    );

    assert.equal(response.status, 200);
    assert.ok((await response.arrayBuffer()).byteLength > 0);

    check(`Artifact available: ${name}`);
  }

  cookie = '';

  await request(`/analyses/${analysisId}`, {}, 401);
  check('Unauthenticated access denied');

  await request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `integration-${randomUUID()}@example.com`,
      password: randomUUID() + '!Aa9'
    })
  }, 201);

  await request(`/analyses/${analysisId}`, {}, 404);
  check('Cross-user access denied');

  console.log(`\nSUCCESS: ${passed} checks passed`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
