import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import connectDatabase from './config/database.js';
import Category from './models/Category.js';
import Product from './models/Product.js';
import User from './models/User.js';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../.env') });

const categories = [
  { categoryName: 'Home & Living', slug: 'home-living', description: 'Thoughtful essentials for everyday spaces.', image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=900&q=85' },
  { categoryName: 'Accessories', slug: 'accessories', description: 'Small details, considered design.', image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=85' },
  { categoryName: 'Personal Care', slug: 'personal-care', description: 'Simple rituals for feeling your best.', image: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=85' }
];

const products = [
  { productName: 'Arc Table Lamp', slug: 'arc-table-lamp', description: 'A sculptural table lamp with a warm, diffused glow and a tactile powder-coated finish. Designed to bring calm light to reading corners and bedside tables.', price: 6850, categorySlug: 'home-living', image: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1000&q=85', stock: 18, isFeatured: true, specifications: [{ name: 'Material', value: 'Powder-coated metal' }, { name: 'Use', value: 'Indoor, table-top' }] },
  { productName: 'Everyday Leather Tote', slug: 'everyday-leather-tote', description: 'A roomy, beautifully considered carryall made for workdays and weekends. Includes a secure interior pocket and reinforced handles.', price: 9200, categorySlug: 'accessories', image: 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1000&q=85', stock: 12, isFeatured: true, specifications: [{ name: 'Material', value: 'Leather' }, { name: 'Features', value: 'Interior secure pocket' }] },
  { productName: 'Stoneware Pour-over Set', slug: 'stoneware-pour-over-set', description: 'A hand-finished ceramic dripper and matching cup for a slower morning coffee ritual. Each piece has a naturally varied glaze.', price: 3850, categorySlug: 'home-living', image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1000&q=85', stock: 24, isFeatured: true, specifications: [{ name: 'Material', value: 'Glazed stoneware' }, { name: 'Includes', value: 'Dripper and cup' }] },
  { productName: 'Daily Hydration Serum', slug: 'daily-hydration-serum', description: 'A lightweight daily serum for a comfortable, hydrated feel. Fragrance-free and suitable for a simple morning or evening routine.', price: 2450, categorySlug: 'personal-care', image: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=1000&q=85', stock: 30, isFeatured: false, specifications: [{ name: 'Routine', value: 'Morning and evening' }, { name: 'Formula', value: 'Fragrance-free' }] },
  { productName: 'Minimal Watch', slug: 'minimal-watch', description: 'A clean, versatile timepiece with a brushed steel case, scratch-resistant glass, and an interchangeable strap.', price: 7800, categorySlug: 'accessories', image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1000&q=85', stock: 9, isFeatured: true },
  { productName: 'Linen Cushion Cover', slug: 'linen-cushion-cover', description: 'Relaxed woven linen with a soft washed finish. A simple, lasting layer for sofas, reading chairs, and beds.', price: 1950, categorySlug: 'home-living', image: 'https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?auto=format&fit=crop&w=1000&q=85', stock: 4, isFeatured: false },
  { productName: 'Botanical Hand Wash', slug: 'botanical-hand-wash', description: 'A gentle, plant-derived hand wash in a refillable amber bottle, with a fresh botanical scent.', price: 1250, categorySlug: 'personal-care', image: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=1000&q=85', stock: 35, isFeatured: false },
  { productName: 'Canvas Weekender', slug: 'canvas-weekender', description: 'A durable cotton-canvas weekender with thoughtful pockets, sturdy hardware, and room for a short escape.', price: 6450, categorySlug: 'accessories', image: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1000&q=85', stock: 0, isFeatured: false }
];

async function seed() {
  await connectDatabase();
  const savedCategories = new Map();
  for (const category of categories) {
    const saved = await Category.findOneAndUpdate({ slug: category.slug }, { $setOnInsert: category }, { upsert: true, new: true });
    savedCategories.set(category.slug, saved._id);
  }
  for (const { categorySlug, ...product } of products) {
    await Product.updateOne(
      { slug: product.slug },
      { $setOnInsert: { ...product, category: savedCategories.get(categorySlug), isNewArrival: true } },
      { upsert: true }
    );
  }

  if (Boolean(process.env.ADMIN_EMAIL) !== Boolean(process.env.ADMIN_PASSWORD)) {
    throw new Error('Set both ADMIN_EMAIL and ADMIN_PASSWORD to create the initial administrator.');
  }
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{16,}$/.test(process.env.ADMIN_PASSWORD)) {
      throw new Error('ADMIN_PASSWORD must be at least 16 characters and include uppercase, lowercase, a number, and a symbol.');
    }
    const existing = await User.findOne({ email: process.env.ADMIN_EMAIL.toLowerCase() });
    if (!existing) {
      await User.create({
        fullName: 'Store Administrator',
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
        role: 'admin'
      });
      console.log('Initial administrator account created.');
    } else if (existing.role !== 'admin') {
      throw new Error('ADMIN_EMAIL already belongs to a customer account. Use a separate administrator email.');
    } else {
      console.log('Administrator account already exists; it was not changed.');
    }
  } else {
    console.log('ADMIN_EMAIL and ADMIN_PASSWORD are unset; no administrator was created.');
  }

  console.log('Seed data is ready.');
}

seed()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
