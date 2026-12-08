import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import Product from '../models/Product.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { calculateOrderTotals } from '../utils/orderTotals.js';

async function restoreStock(lines) {
  await Promise.all(lines.map(line => Product.updateOne({ _id: line.product }, { $inc: { stock: line.quantity } })));
}

export const createOrder = asyncHandler(async (req, res) => {
  if (req.user.role !== 'customer') {
    throw new AppError(403, 'Administrator accounts cannot place customer orders.');
  }
  const { products, shippingAddress, paymentMethod } = req.body;
  const quantities = new Map();
  for (const line of products) {
    quantities.set(line.productId, (quantities.get(line.productId) || 0) + Number(line.quantity));
  }
  if ([...quantities.values()].some(quantity => !Number.isInteger(quantity) || quantity < 1 || quantity > 50)) {
    throw new AppError(400, 'Each item quantity must be between 1 and 50.');
  }

  const reserved = [];
  const lines = [];
  try {
    for (const [productId, quantity] of quantities) {
      if (!mongoose.isValidObjectId(productId)) throw new AppError(400, 'The cart contains an invalid product.');
      const product = await Product.findOneAndUpdate(
        { _id: productId, isActive: true, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { new: true }
      );
      if (!product) throw new AppError(409, 'An item in your cart is unavailable or has insufficient stock. Please refresh your cart.');
      reserved.push({ product: product._id, quantity });
      const unitPrice = Math.round(product.price * 100) / 100;
      lines.push({ product: product._id, productName: product.productName, image: product.image, unitPrice, quantity });
    }

    const totals = calculateOrderTotals(
      lines,
      Number(process.env.SHIPPING_FEE_KES || 350),
      Number(process.env.FREE_SHIPPING_THRESHOLD_KES || 5000)
    );
    const subtotal = totals.subtotal;
    const shippingFee = totals.shippingFee;
    const totalAmount = totals.totalAmount;
    if (paymentMethod === 'mpesa' && !Number.isInteger(totalAmount)) {
      throw new AppError(400, 'M-Pesa requires a whole-shilling order total. Adjust the cart or choose another payment method.');
    }
    const order = await Order.create({
      userId: req.user._id,
      products: lines,
      shippingAddress,
      paymentMethod,
      subtotal,
      shippingFee,
      totalAmount
    });
    res.status(201).json({ order });
  } catch (error) {
    await restoreStock(reserved);
    throw error;
  }
});

export const listOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ orders });
});

export const getOrder = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.user.role !== 'admin') filter.userId = req.user._id;
  const order = await Order.findOne(filter).populate('userId', 'fullName email').lean();
  if (!order) throw new AppError(404, 'Order not found.');
  res.json({ order });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, userId: req.user._id });
  if (!order) throw new AppError(404, 'Order not found.');
  const canCancelCod = order.paymentMethod === 'cod' && order.paymentStatus === 'pending';
  const canCancelFailedOnline = ['card', 'mpesa'].includes(order.paymentMethod) && order.paymentStatus === 'failed';
  if (order.orderStatus !== 'pending' || (!canCancelCod && !canCancelFailedOnline)) {
    throw new AppError(409, 'This order can no longer be cancelled online.');
  }
  if (await Payment.exists({ orderId: order._id, paymentStatus: 'pending' })) {
    throw new AppError(409, 'A payment attempt is still pending for this order.');
  }
  const cancelled = await Order.findOneAndUpdate(
    { _id: order._id, orderStatus: 'pending', paymentStatus: order.paymentStatus },
    { orderStatus: 'cancelled' },
    { new: true }
  );
  if (!cancelled) throw new AppError(409, 'This order can no longer be cancelled online.');
  order.orderStatus = cancelled.orderStatus;
  await restoreStock(order.products);
  res.json({ order });
});

export const adminListOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find().populate('userId', 'fullName email').sort({ createdAt: -1 }).limit(200).lean();
  res.json({ orders });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new AppError(404, 'Order not found.');
  const transitions = {
    pending: ['processing', 'cancelled'],
    processing: ['shipped', 'cancelled'],
    shipped: ['delivered'],
    delivered: [],
    cancelled: []
  };
  if (!transitions[order.orderStatus].includes(req.body.orderStatus)) {
    throw new AppError(409, `Cannot change an order from ${order.orderStatus} to ${req.body.orderStatus}.`);
  }
  if (req.body.orderStatus === 'processing' && order.paymentMethod !== 'cod' && order.paymentStatus !== 'paid') {
    throw new AppError(409, 'Online orders can only be processed after the provider confirms payment.');
  }
  if (req.body.orderStatus === 'cancelled') {
    const canCancelCod = order.paymentMethod === 'cod' && order.paymentStatus === 'pending';
    const canCancelFailedOnline = ['card', 'mpesa'].includes(order.paymentMethod) && order.paymentStatus === 'failed';
    if ((!canCancelCod && !canCancelFailedOnline) || await Payment.exists({ orderId: order._id, paymentStatus: 'pending' })) {
      throw new AppError(409, 'This order cannot be cancelled while payment is complete or pending.');
    }
  }
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, orderStatus: order.orderStatus, paymentStatus: order.paymentStatus },
    { orderStatus: req.body.orderStatus },
    { new: true }
  );
  if (!updated) throw new AppError(409, 'The order changed before this update could be saved.');
  if (updated.orderStatus === 'cancelled') await restoreStock(order.products);
  res.json({ order: updated });
});

export const markCashCollected = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new AppError(404, 'Order not found.');
  if (order.paymentMethod !== 'cod' || order.orderStatus !== 'delivered' || order.paymentStatus !== 'pending') {
    throw new AppError(409, 'Only delivered cash-on-delivery orders can be marked collected.');
  }
  order.paymentStatus = 'paid';
  await order.save();
  res.json({ order });
});
