import multer from 'multer';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import AppError from '../utils/AppError.js';

const uploadDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads');

const allowedTypes = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/avif', '.avif']
]);

const parseImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => {
    if (!allowedTypes.has(file.mimetype)) return done(new AppError(400, 'Upload a JPEG, PNG, WebP, or AVIF image.'));
    done(null, true);
  }
}).single('imageFile');

export function productImageUpload(req, res, next) {
  parseImage(req, res, async error => {
    if (error) return next(error);
    if (!req.file) return next();
    try {
      const actualType = await fileTypeFromBuffer(req.file.buffer);
      if (!actualType || actualType.mime !== req.file.mimetype || !allowedTypes.has(actualType.mime)) {
        return next(new AppError(400, 'The uploaded file content is not a supported image.'));
      }
      const filename = `${randomUUID()}${allowedTypes.get(actualType.mime)}`;
      await mkdir(uploadDirectory, { recursive: true });
      await writeFile(path.join(uploadDirectory, filename), req.file.buffer, { flag: 'wx' });
      req.file.filename = filename;
      req.file.path = path.join(uploadDirectory, filename);
      delete req.file.buffer;
      next();
    } catch (writeError) {
      next(writeError);
    }
  });
}
