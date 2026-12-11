import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import { getMpesaToken, getStripe, mpesaPassword, mpesaTimestamp, mpesaUrl } from '../config/paymentProviders.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { normalizeKenyanPhone } from '../utils/phone.js';
import getBaseUrl from '../utils/baseUrl.js';

async function postMpesa(path, body) {
  const token = await getMpesaToken();
  const response = await fetch(mpesaUrl(path), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new AppError(502, 'The M-Pesa service could not process the request.');
  return data;
}

async function simulateDemoPayment(order, userId, res) {
  const payment = new Payment({
    orderId: order._id,
    userId,
    amount: order.totalAmount,
    paymentMethod: order.paymentMethod
  });
  await payment.save();

  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      userId,
      orderStatus: 'pending',
      paymentStatus: order.paymentStatus
    },
    { $set: { paymentStatus: 'paid', orderStatus: 'processing' } },
    { new: true }
  );
  if (!updatedOrder) {
    payment.paymentStatus = 'failed';
    await payment.save();
    throw new AppError(409, 'This order changed before demo payment could be completed.');
  }

  payment.paymentStatus = 'paid';
  payment.transactionReference = `DEMO-${payment._id.toString()}`;
  await payment.save();
  res.status(201).json({
    paymentId: payment._id,
    demo: true,
    message: 'Demo payment completed. No real payment was taken.'
  });
}

export const initiatePayment = asyncHandler(async (req, res) => {
  const { orderId } = req.body;
  let order = await Order.findOne({ _id: orderId, userId: req.user._id });
  if (!order) throw new AppError(404, 'Order not found.');
  if (!['card', 'mpesa'].includes(order.paymentMethod)) throw new AppError(400, 'This order does not require an online payment.');
  if (!['pending', 'failed'].includes(order.paymentStatus) || order.orderStatus !== 'pending') throw new AppError(409, 'This order is not awaiting payment.');
  if (process.env.DEMO_PAYMENTS_ENABLED === 'true') {
    await simulateDemoPayment(order, req.user._id, res);
    return;
  }

  const pendingPayment = await Payment.findOne({ orderId: order._id, paymentStatus: 'pending' });
  let stripe;
  let mpesaPhone;
  if (order.paymentMethod === 'card') {
    stripe = getStripe();
    if (!getBaseUrl()) throw new AppError(503, 'Card payment return URLs are not configured.');
  } else {
    if (!Number.isInteger(order.totalAmount)) throw new AppError(400, 'M-Pesa requires a whole-shilling order total.');
    mpesaPhone = normalizeKenyanPhone(order.shippingAddress.phone);
  }
  if (pendingPayment) {
    if (order.paymentMethod === 'card' && pendingPayment.providerSessionId) {
      const session = await stripe.checkout.sessions.retrieve(pendingPayment.providerSessionId);
      if (session.status === 'open' && session.url) {
        res.json({ paymentId: pendingPayment._id, checkoutUrl: session.url });
        return;
      }
      if (session.status === 'expired' && session.payment_status !== 'paid') {
        pendingPayment.paymentStatus = 'failed';
        await pendingPayment.save();
        order = await Order.findOneAndUpdate(
          { _id: order._id, orderStatus: 'pending', paymentStatus: 'pending' },
          { paymentStatus: 'failed' },
          { new: true }
        ) || order;
      } else {
        throw new AppError(409, 'Payment confirmation is still pending. Refresh the order status in a moment.');
      }
    } else {
      throw new AppError(409, 'A payment prompt is already pending for this order. Check your phone or wait for confirmation.');
    }
  }
  if (order.paymentStatus === 'failed') {
    order = await Order.findOneAndUpdate(
      { _id: order._id, userId: req.user._id, orderStatus: 'pending', paymentStatus: 'failed' },
      { paymentStatus: 'pending' },
      { new: true }
    );
    if (!order) throw new AppError(409, 'This order changed before a new payment could be started.');
  }

  const payment = new Payment({
    orderId: order._id,
    userId: req.user._id,
    amount: order.totalAmount,
    paymentMethod: order.paymentMethod
  });

  if (order.paymentMethod === 'card') {
    const baseUrl = getBaseUrl();
    try {
      await payment.save();
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        client_reference_id: order._id.toString(),
        metadata: { paymentId: payment._id.toString(), orderId: order._id.toString() },
        line_items: [
          ...order.products.map(item => ({
            quantity: item.quantity,
            price_data: {
              currency: 'kes',
              unit_amount: Math.round(item.unitPrice * 100),
              product_data: { name: item.productName, images: item.image.startsWith('http') ? [item.image] : [] }
            }
          })),
          ...(order.shippingFee ? [{
            quantity: 1,
            price_data: {
              currency: 'kes',
              unit_amount: Math.round(order.shippingFee * 100),
              product_data: { name: 'Shipping' }
            }
          }] : [])
        ],
        success_url: `${baseUrl}/order-success.html?orderId=${encodeURIComponent(order._id.toString())}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/order-success.html?orderId=${encodeURIComponent(order._id.toString())}&payment=cancelled`
      });
      if (!session.url) throw new Error('Stripe did not return a checkout URL.');
      payment.providerSessionId = session.id;
      await payment.save();
      res.status(201).json({ paymentId: payment._id, checkoutUrl: session.url });
    } catch (error) {
      if (error.code === 11000) throw new AppError(409, 'A payment attempt is already pending for this order.');
      if (!payment.isNew) {
        payment.paymentStatus = 'failed';
        await payment.save();
        await Order.updateOne({ _id: order._id, orderStatus: 'pending', paymentStatus: 'pending' }, { paymentStatus: 'failed' });
      }
      if (error instanceof AppError && error.statusCode === 503) throw error;
      throw new AppError(502, 'Could not create a card checkout session. You can try again.');
    }
    return;
  }

  const timestamp = mpesaTimestamp();
  try {
    await payment.save();
    const result = await postMpesa('/mpesa/stkpush/v1/processrequest', {
      BusinessShortCode: process.env.MPESA_SHORTCODE,
      Password: mpesaPassword(timestamp),
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: order.totalAmount,
      PartyA: mpesaPhone,
      PartyB: process.env.MPESA_SHORTCODE,
      PhoneNumber: mpesaPhone,
      CallBackURL: process.env.MPESA_CALLBACK_URL,
      AccountReference: order._id.toString().slice(-12),
      TransactionDesc: 'E-commerce order'
    });
    if (String(result.ResponseCode) !== '0' || !result.CheckoutRequestID) {
      throw new AppError(502, 'M-Pesa did not accept the payment request.');
    }
    payment.providerRequestId = result.CheckoutRequestID;
    await payment.save();
    res.status(201).json({
      paymentId: payment._id,
      message: 'Check your phone and approve the M-Pesa payment prompt.',
      checkoutRequestId: result.CheckoutRequestID
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError(409, 'A payment attempt is already pending for this order.');
    if (!payment.isNew) {
      payment.paymentStatus = 'failed';
      await payment.save();
      await Order.updateOne({ _id: order._id, orderStatus: 'pending', paymentStatus: 'pending' }, { paymentStatus: 'failed' });
    }
    if (error instanceof AppError && error.statusCode === 503) throw error;
    throw new AppError(502, 'Could not start the M-Pesa payment. You can try again.');
  }
});

export const stripeWebhook = asyncHandler(async (req, res) => {
  const stripe = getStripe();
  const signature = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new AppError(400, 'Invalid payment-provider signature.');
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object;
    if (session.payment_status === 'paid') {
      const payment = await Payment.findOne({ providerSessionId: session.id });
      if (payment && session.currency === 'kes' && session.amount_total === Math.round(payment.amount * 100)) {
        const order = await Order.findById(payment.orderId);
        if (order) {
          payment.paymentStatus = 'paid';
          payment.transactionReference = String(session.payment_intent || session.id);
          await payment.save();
          if (order.paymentStatus !== 'paid') {
            order.paymentStatus = 'paid';
            if (order.orderStatus !== 'cancelled') order.orderStatus = 'processing';
            await order.save();
          }
        }
      }
    }
  } else if (event.type === 'checkout.session.async_payment_failed' || event.type === 'checkout.session.expired') {
    const session = event.data.object;
    const payment = await Payment.findOne({ providerSessionId: session.id, paymentStatus: 'pending' });
    if (payment) {
      payment.paymentStatus = 'failed';
      await payment.save();
      await Order.updateOne({ _id: payment.orderId, paymentStatus: 'pending' }, { paymentStatus: 'failed' });
    }
  }

  res.json({ received: true });
});

export const mpesaCallback = asyncHandler(async (req, res) => {
  const callback = req.body?.Body?.stkCallback;
  if (callback?.CheckoutRequestID) {
    const payment = await Payment.findOne({
      providerRequestId: callback.CheckoutRequestID,
      paymentMethod: 'mpesa',
      paymentStatus: 'pending'
    });
    if (payment) {
      const timestamp = mpesaTimestamp();
      const result = await postMpesa('/mpesa/stkpushquery/v1/query', {
        BusinessShortCode: process.env.MPESA_SHORTCODE,
        Password: mpesaPassword(timestamp),
        Timestamp: timestamp,
        CheckoutRequestID: callback.CheckoutRequestID
      });
      const items = callback.CallbackMetadata?.Item || [];
      const amount = Number(items.find(item => item.Name === 'Amount')?.Value);
      const receipt = items.find(item => item.Name === 'MpesaReceiptNumber')?.Value;
      if (String(result.ResponseCode) === '0' && String(result.ResultCode) === '0' && amount === payment.amount && receipt) {
        const order = await Order.findById(payment.orderId);
        if (order && order.paymentStatus === 'pending') {
          payment.paymentStatus = 'paid';
          payment.transactionReference = String(receipt);
          await payment.save();
          order.paymentStatus = 'paid';
          if (order.orderStatus !== 'cancelled') order.orderStatus = 'processing';
          await order.save();
        }
      } else if (String(result.ResponseCode) === '0' && ['1', '1032', '2001'].includes(String(result.ResultCode))) {
        payment.paymentStatus = 'failed';
        await payment.save();
        await Order.updateOne({ _id: payment.orderId, paymentStatus: 'pending' }, { paymentStatus: 'failed' });
      }
    }
  }
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

export const getPayment = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.user.role !== 'admin') filter.userId = req.user._id;
  const payment = await Payment.findOne(filter).select('-providerRequestId -providerSessionId').lean();
  if (!payment) throw new AppError(404, 'Payment not found.');
  res.json({ payment });
});
