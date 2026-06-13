import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import multer from 'multer';
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { processOfferPhoto, processAvatar } from '../lib/offer-image.js';

export const uploadsApi = Router();
uploadsApi.use(requireAuth, requireFarmer);

// Plik trzymamy w pamięci (sharp przetworzy buffer). Limit 10 MB, tylko obrazy.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const okType = /^image\/(jpe?g|png|webp|heic|heif)$/.test(file.mimetype);
    cb(null, okType);
  },
});

/** POST /api/uploads/offer-photo — pole `photo`. Zwraca { url } przetworzonego zdjęcia. */
uploadsApi.post('/offer-photo', upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json(fail('api.upload.unsupportedType'));
    const result = await processOfferPhoto(req.file.buffer, req.user!.id);
    res.status(201).json(ok('api.upload.success', result));
  } catch (error) {
    logger.error('Błąd /uploads/offer-photo', { error });
    res.status(400).json(fail('api.upload.failed'));
  }
});

/**
 * POST /api/uploads/avatar — pole `avatar`. Zwraca { url } przetworzonego (kwadrat) awatara.
 * Router jest pod `requireFarmer` (MVP: panel konta = tylko rolnik), więc awatar też wymaga tej roli.
 * Jeśli w przyszłości klienci dostaną panel konta, wystarczy przenieść tę trasę pod osobny router z `requireAuth`.
 */
uploadsApi.post('/avatar', upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json(fail('api.upload.unsupportedType'));
    const result = await processAvatar(req.file.buffer, req.user!.id);
    res.status(201).json(ok('api.upload.success', result));
  } catch (error) {
    logger.error('Błąd /uploads/avatar', { error });
    res.status(400).json(fail('api.upload.failed'));
  }
});

const multerError: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json(fail('api.upload.tooLarge'));
  }
  next(err);
};
uploadsApi.use(multerError);
