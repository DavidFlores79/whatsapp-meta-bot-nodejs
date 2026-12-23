const crypto = require('crypto');
const express = require('express');

/**
 * Meta signs the exact bytes it sends, so the signature check needs the body before parsing.
 * Meta sends payloads of up to 3 MB.
 */
const parseJsonKeepingRawBody = express.json({
  limit: '3mb',
  verify: (req, res, buffer) => { req.rawBody = buffer; },
});

const isSignedBy = (appSecret, rawBody, signature) => {
  if (!rawBody || !signature) return false;

  const expected = Buffer.from(
    `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`
  );
  const received = Buffer.from(signature);

  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

/**
 * Only accept webhook events signed by Meta with the app secret.
 * Without WHATSAPP_APP_SECRET events can't be checked, so they are accepted with a warning.
 */
const verifyWebhookSignature = (req, res, next) => {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();

  if (!appSecret) {
    console.warn('⚠️ WHATSAPP_APP_SECRET is not set: webhook signature not checked');
    return next();
  }

  if (!isSignedBy(appSecret, req.rawBody, req.get('x-hub-signature-256'))) {
    console.warn('⚠️ Webhook rejected: invalid signature');
    return res.sendStatus(401);
  }

  next();
};

module.exports = { parseJsonKeepingRawBody, verifyWebhookSignature };
