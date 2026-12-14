import multer from 'multer';
import config from '../config.js';
import { badRequest } from '../lib/httpError.js';
import { sniffImage } from '../lib/imageSniff.js';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxImageBytes, files: config.maxImagesPerProperty, fields: 40, fieldSize: 20_000 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED.has(file.mimetype)) return cb(badRequest('Only JPG, PNG, WebP or AVIF images are allowed.'));
    cb(null, true);
  },
}).array('images', config.maxImagesPerProperty);

/** Parses multipart "images" (max 4) and verifies each file really is an image by its bytes. */
export function uploadImages(req, res, next) {
  multerUpload(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') return next(badRequest(`Each image must be under ${config.maxImageBytes / 1024 / 1024} MB.`));
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return next(badRequest(`You can upload at most ${config.maxImagesPerProperty} images.`));
        return next(badRequest('Upload failed: ' + err.message));
      }
      return next(err);
    }
    try {
      req.images = (req.files || []).map((f, i) => {
        const kind = sniffImage(f.buffer);
        if (!kind) throw badRequest(`"${f.originalname}" is not a valid image file.`);
        return { buffer: f.buffer, mime: kind.mime, ext: kind.ext, name: `property-${Date.now()}-${i}.${kind.ext}` };
      });
      next();
    } catch (e) {
      next(e);
    }
  });
}
