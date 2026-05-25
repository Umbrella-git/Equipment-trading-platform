import { Router } from 'express';
import { recognize } from '../controllers/ocr.js';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';

const router = Router();

router.post('/recognize', authMiddleware, adminMiddleware, recognize);

export default router;
