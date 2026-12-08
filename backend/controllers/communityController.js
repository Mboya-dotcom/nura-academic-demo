import ContactMessage from '../models/ContactMessage.js';
import NewsletterSubscriber from '../models/NewsletterSubscriber.js';
import Review from '../models/Review.js';
import asyncHandler from '../utils/asyncHandler.js';

export const latestReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find().populate('productId', 'productName').sort({ createdAt: -1 }).limit(3).lean();
  res.json({ reviews });
});

export const submitContact = asyncHandler(async (req, res) => {
  await ContactMessage.create(req.body);
  res.status(201).json({ message: 'Your message has been received. Our team will get back to you.' });
});

export const subscribeNewsletter = asyncHandler(async (req, res) => {
  await NewsletterSubscriber.updateOne(
    { email: req.body.email.toLowerCase() },
    { $setOnInsert: { email: req.body.email.toLowerCase() } },
    { upsert: true }
  );
  res.status(201).json({ message: 'You are subscribed to the newsletter.' });
});
