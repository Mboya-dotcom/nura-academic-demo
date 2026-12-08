import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === 'true',
  sameSite: 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000
});

function publicUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    address: user.address,
    role: user.role
  };
}

function setSession(res, user) {
  const token = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('session', token, cookieOptions());
}

export const register = asyncHandler(async (req, res) => {
  const { fullName, email, password } = req.body;
  if (await User.exists({ email: email.toLowerCase() })) throw new AppError(409, 'An account with that email already exists.');
  const user = await User.create({ fullName, email, password });
  setSession(res, user);
  res.status(201).json({ user: publicUser(user) });
});

export const login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+password');
  if (!user || !user.isActive || !(await user.comparePassword(req.body.password))) {
    throw new AppError(401, 'Email or password is incorrect.');
  }
  setSession(res, user);
  res.json({ user: publicUser(user) });
});

export function logout(req, res) {
  res.clearCookie('session', {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    path: '/'
  });
  res.status(204).end();
}

export const me = (req, res) => res.json({ user: publicUser(req.user) });

export const updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phone, address } = req.body;
  if (fullName !== undefined) req.user.fullName = fullName;
  if (phone !== undefined) req.user.phone = phone;
  if (address !== undefined) req.user.address = address;
  await req.user.save();
  res.json({ user: publicUser(req.user) });
});

export const updatePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw new AppError(400, 'Current password is incorrect.');
  user.password = req.body.newPassword;
  await user.save();
  setSession(res, user);
  res.json({ message: 'Password updated.' });
});
