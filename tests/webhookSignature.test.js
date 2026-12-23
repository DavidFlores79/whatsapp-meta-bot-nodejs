const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const express = require('express');
const { parseJsonKeepingRawBody, verifyWebhookSignature } = require('../src/middleware/webhookSignatureMiddleware');
const { maskPhone } = require('../src/shared/logHelper');

const SECRET = 'test-secret';
const BODY = JSON.stringify({ entry: [{ text: 'Añadir ✅' }] });
const sign = (body, secret = SECRET) =>
  `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;

let server;

before(async () => {
  const app = express();
  app.use(parseJsonKeepingRawBody);
  app.post('/', verifyWebhookSignature, (req, res) => res.send('EVENT_RECEIVED'));
  await new Promise((resolve) => { server = app.listen(0, resolve); });
});
after(() => server.close());
beforeEach(() => { process.env.WHATSAPP_APP_SECRET = SECRET; });

const send = async (body, signature) => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(signature && { 'x-hub-signature-256': signature }),
    },
    body,
  });
  return response.status;
};

test('accepts events signed with the app secret', async () => {
  assert.equal(await send(BODY, sign(BODY)), 200);
});

test('rejects missing, wrong and malformed signatures', async () => {
  assert.equal(await send(BODY), 401);
  assert.equal(await send(BODY, sign(BODY, 'other-secret')), 401);
  assert.equal(await send(BODY, 'sha256=abc'), 401);
});

test('rejects a body changed after signing', async () => {
  assert.equal(await send(BODY.replace('Añadir', 'Borrar'), sign(BODY)), 401);
});

test('accepts large signed events', async () => {
  const body = JSON.stringify({ entry: ['x'.repeat(500_000)] });
  assert.equal(await send(body, sign(body)), 200);
});

test('accepts events with a warning while the app secret is not set', async () => {
  delete process.env.WHATSAPP_APP_SECRET;
  assert.equal(await send(BODY), 200);
});

test('maskPhone keeps only the last 4 digits', () => {
  assert.equal(maskPhone('520000004567'), '***4567');
  assert.equal(maskPhone(undefined), 'unknown');
});
