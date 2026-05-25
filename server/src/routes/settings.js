import { Router } from 'express';
import { getAll, update } from '../controllers/settings.js';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, adminMiddleware, getAll);
router.put('/', authMiddleware, adminMiddleware, update);

export default router;
