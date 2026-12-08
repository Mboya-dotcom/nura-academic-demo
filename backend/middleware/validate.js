import { validationResult } from 'express-validator';
import { unlink } from 'node:fs/promises';
import AppError from '../utils/AppError.js';

export default async function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    if (req.file?.path) {
      try {
        await unlink(req.file.path);
      } catch (error) {
        if (error.code !== 'ENOENT') return next(error);
      }
    }
    return next(new AppError(400, errors.array().map(error => error.msg).join('. ')));
  }
  next();
}
