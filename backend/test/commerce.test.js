import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateOrderTotals } from '../utils/orderTotals.js';
import { normalizeKenyanPhone } from '../utils/phone.js';
import { mpesaTimestamp } from '../config/paymentProviders.js';
import getBaseUrl from '../utils/baseUrl.js';
import { createOrder } from '../controllers/orderController.js';
import { initiatePayment } from '../controllers/paymentController.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

test('delivery is charged below the configured threshold and waived at the threshold', () => {
  assert.deepEqual(calculateOrderTotals([{ unitPrice: 1200, quantity: 1 }], 350, 5000), {
    subtotal: 1200,
    shippingFee: 350,
    totalAmount: 1550
  });
  assert.deepEqual(calculateOrderTotals([{ unitPrice: 2500, quantity: 2 }], 350, 5000), {
    subtotal: 5000,
    shippingFee: 0,
    totalAmount: 5000
  });
});

test('order totals round money to two decimal places', () => {
  assert.deepEqual(calculateOrderTotals([
    { unitPrice: 10.1, quantity: 3 },
    { unitPrice: 0.2, quantity: 1 }
  ], 0, 1000), { subtotal: 30.5, shippingFee: 0, totalAmount: 30.5 });
});

test('order totals reject empty orders and invalid prices or quantities', () => {
  assert.throws(() => calculateOrderTotals([], 350, 5000), /at least one product/);
  assert.throws(() => calculateOrderTotals([{ unitPrice: -1, quantity: 1 }], 350, 5000), /invalid/);
  assert.throws(() => calculateOrderTotals([{ unitPrice: 1, quantity: 0 }], 350, 5000), /invalid/);
});

test('Kenyan mobile numbers normalize to international format', () => {
  assert.equal(normalizeKenyanPhone('0712 345 678'), '254712345678');
  assert.equal(normalizeKenyanPhone('+254 712 345 678'), '254712345678');
  assert.equal(normalizeKenyanPhone('712345678'), '254712345678');
  assert.throws(() => normalizeKenyanPhone('555-0100'), /valid Kenyan mobile/);
});

test('passwords are stored as bcrypt hashes and checked without exposing plaintext', async () => {
  const hash = await bcrypt.hash('NuraSecure#Pass2026', 4);
  assert.match(hash, /^\$2[aby]\$/);
  assert.equal(await bcrypt.compare('NuraSecure#Pass2026', hash), true);
  assert.equal(await bcrypt.compare('wrong-password', hash), false);
});

test('M-Pesa timestamp uses the Daraja 14-digit timestamp format', () => {
  assert.match(mpesaTimestamp(), /^\d{14}$/);
});

test('administrator accounts are rejected before creating an order', async () => {
  const error = await new Promise(resolve => {
    createOrder({ user: { role: 'admin' } }, {}, resolve);
  });

  assert.equal(error.statusCode, 403);
  assert.match(error.message, /cannot place customer orders/);
});

test('demo payments complete online orders without contacting a payment provider', async t => {
  const originalDemoPaymentsEnabled = process.env.DEMO_PAYMENTS_ENABLED;
  process.env.DEMO_PAYMENTS_ENABLED = 'true';
  t.after(() => {
    if (originalDemoPaymentsEnabled === undefined) delete process.env.DEMO_PAYMENTS_ENABLED;
    else process.env.DEMO_PAYMENTS_ENABLED = originalDemoPaymentsEnabled;
  });

  const order = {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    paymentMethod: 'card',
    paymentStatus: 'pending',
    orderStatus: 'pending',
    totalAmount: 1250
  };
  const savedPayments = [];
  t.mock.method(Order, 'findOne', async () => order);
  t.mock.method(Order, 'findOneAndUpdate', async (_filter, update) => {
    Object.assign(order, update.$set);
    return order;
  });
  t.mock.method(Payment.prototype, 'save', async function () {
    savedPayments.push({
      paymentStatus: this.paymentStatus,
      transactionReference: this.transactionReference
    });
    return this;
  });

  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  let nextError;
  await initiatePayment(
    { body: { orderId: order._id }, user: { _id: order.userId } },
    response,
    error => { nextError = error; }
  );

  assert.equal(nextError, undefined);
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.demo, true);
  assert.match(response.body.message, /No real payment was taken/);
  assert.equal(order.paymentStatus, 'paid');
  assert.equal(order.orderStatus, 'processing');
  assert.deepEqual(savedPayments.map(payment => payment.paymentStatus), ['pending', 'paid']);
  assert.match(savedPayments[1].transactionReference, /^DEMO-/);
});

test('public base URL prefers explicit configuration and supports Render deployments', () => {
  const originalBaseUrl = process.env.BASE_URL;
  const originalRenderUrl = process.env.RENDER_EXTERNAL_URL;
  try {
    process.env.BASE_URL = 'https://store.example.test';
    process.env.RENDER_EXTERNAL_URL = 'https://service.onrender.com';
    assert.equal(getBaseUrl(), 'https://store.example.test');

    delete process.env.BASE_URL;
    assert.equal(getBaseUrl(), 'https://service.onrender.com');
  } finally {
    if (originalBaseUrl === undefined) delete process.env.BASE_URL;
    else process.env.BASE_URL = originalBaseUrl;
    if (originalRenderUrl === undefined) delete process.env.RENDER_EXTERNAL_URL;
    else process.env.RENDER_EXTERNAL_URL = originalRenderUrl;
  }
});
