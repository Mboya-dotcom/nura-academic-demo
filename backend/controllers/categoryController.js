import Category from '../models/Category.js';
import asyncHandler from '../utils/asyncHandler.js';

export const listCategories = asyncHandler(async (req, res) => {
  res.json({ categories: await Category.find().sort({ categoryName: 1 }).lean() });
});

export const createCategory = asyncHandler(async (req, res) => {
  const slug = req.body.slug || req.body.categoryName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const category = await Category.create({ ...req.body, slug });
  res.status(201).json({ category });
});
