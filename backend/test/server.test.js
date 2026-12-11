import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { app, configureApp } from '../server.js';

test('HTTP app serves the storefront and keeps admin pages behind authentication', async () => {
  configureApp();
  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const origin = `http://127.0.0.1:${address.port}`;
  const originalDemoPaymentsEnabled = process.env.DEMO_PAYMENTS_ENABLED;

  try {
    const health = await fetch(`${origin}/api/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });

    process.env.DEMO_PAYMENTS_ENABLED = 'true';
    const config = await fetch(`${origin}/api/config`);
    assert.equal(config.status, 200);
    assert.equal((await config.json()).demoPaymentsEnabled, true);

    const storefront = await fetch(`${origin}/`);
    assert.equal(storefront.status, 200);
    assert.match(await storefront.text(), /Make room for the everyday/);

    const browserScript = await fetch(`${origin}/js/api.js`);
    assert.equal(browserScript.status, 200);
    assert.match(browserScript.headers.get('content-type'), /javascript/);

    const adminPage = await fetch(`${origin}/admin/dashboard.html`, { redirect: 'manual' });
    assert.equal(adminPage.status, 401);
    assert.deepEqual(await adminPage.json(), { error: 'Please sign in to continue.' });
  } finally {
    if (originalDemoPaymentsEnabled === undefined) delete process.env.DEMO_PAYMENTS_ENABLED;
    else process.env.DEMO_PAYMENTS_ENABLED = originalDemoPaymentsEnabled;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
