import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  reviewerName: { type: String, required: true, trim: true, maxlength: 100 },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, required: true, trim: true, maxlength: 1200 },
  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

reviewSchema.index({ userId: 1, productId: 1 }, { unique: true });

export default mongoose.model('Review', reviewSchema);
