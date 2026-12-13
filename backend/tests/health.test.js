import test from 'node:test';
import assert from 'node:assert';
import http from 'http';
import app from '../src/app.js';

test('GET /api/health returns 200 and operational diagnostic data', async () => {
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    const data = await res.json();

    assert.strictEqual(res.status, 200);
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.data.status, 'healthy');
    assert.ok(data.data.database, 'Diagnostics should contain database section');
    assert.ok(data.data.memory, 'Diagnostics should contain memory statistics');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GET /api/invalid-route returns 404 with standardized error response', async () => {
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/non-existent-endpoint`);
    const data = await res.json();

    assert.strictEqual(res.status, 404);
    assert.strictEqual(data.success, false);
    assert.ok(data.message.includes('Route not found'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
