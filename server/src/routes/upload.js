import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { checkUploadLimit } from '../utils/uploadLimit.js';

const router = Router();

router.post('/', authMiddleware, (req, res, next) => {
  const result = checkUploadLimit(req.user, 1);
  if (!result.allowed) {
    return res.status(429).json({ message: result.message, code: 'UPLOAD_LIMIT', used: result.used, limit: result.limit });
  }
  next();
}, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: '请选择图片' });
  res.json({ image: `/uploads/${req.file.filename}` });
});

export default router;
