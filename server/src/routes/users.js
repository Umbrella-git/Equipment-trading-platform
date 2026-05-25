import { Router } from 'express';
import { list, update } from '../controllers/users.js';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, adminMiddleware, list);
router.put('/:id', authMiddleware, adminMiddleware, update);

export default router;
