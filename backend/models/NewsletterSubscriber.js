import mongoose from 'mongoose';

const newsletterSubscriberSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true, unique: true, maxlength: 254 },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('NewsletterSubscriber', newsletterSubscriberSchema);
