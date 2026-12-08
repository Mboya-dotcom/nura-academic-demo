import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  categoryName: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  image: { type: String, trim: true, default: '' },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('Category', categorySchema);
