import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  transactionReference: { type: String, trim: true, default: '' },
  providerSessionId: { type: String, unique: true, sparse: true },
  providerRequestId: { type: String, index: true, sparse: true },
  amount: { type: Number, required: true, min: 0 },
  currency: { type: String, default: 'KES', uppercase: true },
  paymentMethod: { type: String, enum: ['mpesa', 'card'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

paymentSchema.index(
  { orderId: 1 },
  { unique: true, partialFilterExpression: { paymentStatus: 'pending' } }
);
paymentSchema.index({ orderId: 1, createdAt: -1 });

export default mongoose.model('Payment', paymentSchema);
