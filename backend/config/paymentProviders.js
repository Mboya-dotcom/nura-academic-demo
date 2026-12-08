import Stripe from 'stripe';
import AppError from '../utils/AppError.js';

let stripeClient;

export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError(503, 'Card payments are not fully configured on this server.');
  }
  if (!stripeClient) stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  return stripeClient;
}

let mpesaToken;
let mpesaTokenExpiresAt = 0;

function mpesaBaseUrl() {
  return process.env.MPESA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

export async function getMpesaToken() {
  const { MPESA_CONSUMER_KEY: key, MPESA_CONSUMER_SECRET: secret } = process.env;
  if (!key || !secret || !process.env.MPESA_SHORTCODE || !process.env.MPESA_PASSKEY || !process.env.MPESA_CALLBACK_URL) {
    throw new AppError(503, 'M-Pesa payments are not configured on this server.');
  }
  if (mpesaToken && Date.now() < mpesaTokenExpiresAt) return mpesaToken;

  const response = await fetch(`${mpesaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}` }
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new AppError(502, 'Could not authenticate with the M-Pesa service.');
  mpesaToken = data.access_token;
  mpesaTokenExpiresAt = Date.now() + Math.max(0, Number(data.expires_in || 3600) - 60) * 1000;
  return mpesaToken;
}

export function mpesaUrl(path) {
  return `${mpesaBaseUrl()}${path}`;
}

export function mpesaPassword(timestamp) {
  return Buffer.from(`${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`).toString('base64');
}

export function mpesaTimestamp() {
  const date = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}${String(date.getUTCHours()).padStart(2, '0')}${String(date.getUTCMinutes()).padStart(2, '0')}${String(date.getUTCSeconds()).padStart(2, '0')}`;
}
