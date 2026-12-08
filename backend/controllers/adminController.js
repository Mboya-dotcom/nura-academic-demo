import mongoose from 'mongoose';
import ContactMessage from '../models/ContactMessage.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';

export const analytics = asyncHandler(async (req, res) => {
  const lowStockThreshold = Number(process.env.LOW_STOCK_THRESHOLD || 5);
  const [sales, orderCount, customerCount, productCount, lowStockCount, recentOrders, recentPayments] = await Promise.all([
    Order.aggregate([{ $match: { paymentStatus: 'paid' } }, { $group: { _id: null, total: { $sum: '$totalAmount' } } }]),
    Order.countDocuments(),
    User.countDocuments({ role: 'customer' }),
    Product.countDocuments({ isActive: true }),
    Product.countDocuments({ isActive: true, stock: { $lte: lowStockThreshold } }),
    Order.find().populate('userId', 'fullName email').sort({ createdAt: -1 }).limit(8).lean(),
    Payment.find().select('orderId userId transactionReference amount paymentMethod paymentStatus createdAt').populate('userId', 'fullName').sort({ createdAt: -1 }).limit(8).lean()
  ]);
  res.json({
    analytics: {
      totalSales: sales[0]?.total || 0,
      totalOrders: orderCount,
      totalCustomers: customerCount,
      availableProducts: productCount,
      lowStockProducts: lowStockCount,
      lowStockThreshold,
      recentOrders,
      recentPayments
    }
  });
});

export const listCustomers = asyncHandler(async (req, res) => {
  const users = await User.find({ role: 'customer' }).select('fullName email phone address isActive createdAt').sort({ createdAt: -1 }).limit(500).lean();
  res.json({ users });
});

export const updateCustomer = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, 'Invalid customer ID.');
  const user = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'customer' },
    { isActive: req.body.isActive },
    { new: true, runValidators: true }
  ).select('fullName email phone address isActive createdAt');
  if (!user) throw new AppError(404, 'Customer not found.');
  res.json({ user });
});

export const listAdminProducts = asyncHandler(async (req, res) => {
  const products = await Product.find().populate('category', 'categoryName').sort({ createdAt: -1 }).limit(500).lean();
  res.json({ products });
});

export const listRecentPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find().populate('orderId', 'totalAmount orderStatus').populate('userId', 'fullName email').sort({ createdAt: -1 }).limit(100).lean();
  res.json({ payments });
});

export const listContactMessages = asyncHandler(async (req, res) => {
  const messages = await ContactMessage.find().sort({ createdAt: -1 }).limit(100).lean();
  res.json({ messages });
});
