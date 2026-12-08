import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  productName: { type: String, required: true, trim: true, maxlength: 160 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  price: { type: Number, required: true, min: 0 },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  image: { type: String, required: true, trim: true, maxlength: 1000 },
  specifications: [{
    name: { type: String, required: true, trim: true, maxlength: 80 },
    value: { type: String, required: true, trim: true, maxlength: 200 }
  }],
  stock: { type: Number, required: true, min: 0, default: 0 },
  ratings: { average: { type: Number, min: 0, max: 5, default: 0 }, count: { type: Number, min: 0, default: 0 } },
  isFeatured: { type: Boolean, default: false },
  isNewArrival: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

productSchema.index({ productName: 'text', description: 'text' });
productSchema.index({ category: 1, price: 1, isActive: 1 });

export default mongoose.model('Product', productSchema);
