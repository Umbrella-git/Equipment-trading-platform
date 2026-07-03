import { Router } from 'express';
import { recognize, getAttributes, getAttributeConfig, updateAttributeConfig, deleteAttributeConfig, addAttribute, deleteAttribute } from '../controllers/ocr.js';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';

const router = Router();

router.get('/attributes', authMiddleware, getAttributes);
router.post('/recognize', authMiddleware, recognize);

// Attribute config management
router.get('/attribute-config', authMiddleware, adminMiddleware, getAttributeConfig);
router.put('/attribute-config', authMiddleware, adminMiddleware, updateAttributeConfig);
router.delete('/attribute-config/:category/:slot/:attr', authMiddleware, adminMiddleware, deleteAttributeConfig);
router.post('/attributes', authMiddleware, adminMiddleware, addAttribute);
router.delete('/attributes/:name', authMiddleware, adminMiddleware, deleteAttribute);

export default router;
