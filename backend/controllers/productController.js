import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import Review from '../models/Review.js';
import Order from '../models/Order.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';

export const listProducts = asyncHandler(async (req, res) => {
  const { search = '', category, sort = 'newest', featured, latest } = req.query;
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
  const filter = { isActive: true };

  if (typeof search === 'string' && search.trim()) filter.$text = { $search: search.trim().slice(0, 100) };
  if (typeof category === 'string' && category) {
    const categoryDoc = mongoose.isValidObjectId(category)
      ? await Category.findById(category)
      : await Category.findOne({ slug: category.toLowerCase() });
    if (!categoryDoc) return res.json({ products: [], page, pages: 0, total: 0 });
    filter.category = categoryDoc._id;
  }
  if (featured === 'true') filter.isFeatured = true;
  if (latest === 'true') filter.isNewArrival = true;
  if (req.query.availability === 'in-stock') filter.stock = { $gt: 0 };
  if (req.query.availability === 'out-of-stock') filter.stock = 0;
  if (req.query.minPrice !== undefined || req.query.maxPrice !== undefined) {
    filter.price = {};
    for (const [key, operator] of [['minPrice', '$gte'], ['maxPrice', '$lte']]) {
      if (req.query[key] === undefined) continue;
      const value = Number(req.query[key]);
      if (!Number.isFinite(value) || value < 0) throw new AppError(400, `${key} must be a non-negative number.`);
      filter.price[operator] = value;
    }
    if (filter.price.$gte !== undefined && filter.price.$lte !== undefined && filter.price.$gte > filter.price.$lte) {
      throw new AppError(400, 'Minimum price cannot exceed maximum price.');
    }
  }

  const sortOptions = {
    newest: { createdAt: -1 },
    popular: { 'ratings.average': -1, 'ratings.count': -1 },
    'price-asc': { price: 1 },
    'price-desc': { price: -1 },
    name: { productName: 1 }
  };
  const [products, total] = await Promise.all([
    Product.find(filter).populate('category', 'categoryName slug').sort(sortOptions[sort] || sortOptions.newest).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter)
  ]);
  res.json({ products, page, pages: Math.ceil(total / limit), total });
});

export const getProduct = asyncHandler(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, isActive: true }).populate('category', 'categoryName slug').lean();
  if (!product) throw new AppError(404, 'Product not found.');
  const [related, reviews] = await Promise.all([
    Product.find({ category: product.category._id, _id: { $ne: product._id }, isActive: true }).limit(4).lean(),
    Review.find({ productId: product._id }).sort({ createdAt: -1 }).limit(10).lean()
  ]);
  res.json({ product, related, reviews });
});

function productInput(body, image) {
  const rawSpecifications = body.specifications || [];
  const specifications = Array.isArray(rawSpecifications)
    ? rawSpecifications.slice(0, 20)
    : String(rawSpecifications).split('\n').slice(0, 20).map(line => {
      const separator = line.indexOf(':');
      return separator < 1 ? null : { name: line.slice(0, separator).trim(), value: line.slice(separator + 1).trim() };
    }).filter(Boolean);
  const payload = {
    productName: body.productName,
    slug: body.slug || body.productName?.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    description: body.description,
    price: Number(body.price),
    category: body.category,
    image: image || body.image,
    specifications,
    stock: Number(body.stock),
    isFeatured: body.isFeatured === true || body.isFeatured === 'true',
    isNewArrival: body.isNewArrival === true || body.isNewArrival === 'true',
    isActive: body.isActive === undefined ? true : body.isActive === true || body.isActive === 'true'
  };
  if (!payload.image) throw new AppError(400, 'A product image is required.');
  if (payload.specifications.some(item => !item.name || !item.value)) {
    throw new AppError(400, 'Each specification must have both a name and a value.');
  }
  if (!mongoose.isValidObjectId(payload.category)) throw new AppError(400, 'Choose a valid product category.');
  return payload;
}

export const createProduct = asyncHandler(async (req, res) => {
  const payload = productInput(req.body, req.file && `/uploads/${req.file.filename}`);
  if (!await Category.exists({ _id: payload.category })) throw new AppError(400, 'Choose an existing product category.');
  const product = await Product.create(payload);
  res.status(201).json({ product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError(404, 'Product not found.');
  const payload = productInput({ ...product.toObject(), ...req.body }, req.file && `/uploads/${req.file.filename}`);
  if (!await Category.exists({ _id: payload.category })) throw new AppError(400, 'Choose an existing product category.');
  Object.assign(product, payload);
  await product.save();
  res.json({ product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!product) throw new AppError(404, 'Product not found.');
  res.json({ message: 'Product archived.', product });
});

export const listReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ productId: req.params.id }).sort({ createdAt: -1 }).limit(20).lean();
  res.json({ reviews });
});

export const createReview = asyncHandler(async (req, res) => {
  const purchased = await Order.exists({
    userId: req.user._id,
    orderStatus: 'delivered',
    'products.product': req.params.id
  });
  if (!purchased) throw new AppError(403, 'Only customers with a delivered order can review this product.');
  const review = await Review.create({
    userId: req.user._id,
    productId: req.params.id,
    reviewerName: req.user.fullName,
    rating: req.body.rating,
    comment: req.body.comment
  });
  const [summary, product] = await Promise.all([
    Review.aggregate([{ $match: { productId: new mongoose.Types.ObjectId(req.params.id) } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]),
    Product.findById(req.params.id)
  ]);
  product.ratings = { average: Math.round(summary[0].average * 10) / 10, count: summary[0].count };
  await product.save();
  res.status(201).json({ review });
});
