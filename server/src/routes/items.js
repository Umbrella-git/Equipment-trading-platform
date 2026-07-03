import { Router } from 'express';
import { list, detail, create, batchCreate, batchStatus, update, remove, restore, permanentDelete, stats, searchByProps, lookupByCode, sourcesList, categoryFields, priceSuggest } from '../controllers/items.js';
import { authMiddleware } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = Router();

router.get('/fields', categoryFields);
router.get('/sources', authMiddleware, sourcesList);
router.get('/stats', authMiddleware, stats);
router.get('/', authMiddleware, list);
router.get('/code/:code', authMiddleware, lookupByCode);
router.get('/:id/price-suggest', authMiddleware, priceSuggest);
router.get('/:id', authMiddleware, detail);
router.post('/', authMiddleware, upload.single('image'), create);
router.post('/search-props', authMiddleware, searchByProps);
router.post('/batch', authMiddleware, batchCreate);
router.put('/batch-status', authMiddleware, batchStatus);
router.put('/:id/restore', authMiddleware, restore);
router.delete('/:id/permanent', authMiddleware, permanentDelete);
router.put('/:id', authMiddleware, upload.single('image'), update);
router.delete('/:id', authMiddleware, remove);

export default router;
