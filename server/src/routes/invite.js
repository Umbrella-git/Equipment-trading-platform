import { Router } from 'express';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';
import crypto from 'crypto';

const router = Router();

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) code += chars[crypto.randomInt(chars.length)];
  return code;
}

// Admin/owner generates a new invite code
router.post('/generate', authMiddleware, (req, res) => {
  if (!req.user?.permissions?.manageUsers && req.user?.role !== 'admin' && !req.user?.is_owner) {
    return res.status(403).json({ message: '无权限' });
  }
  const code = generateCode();
  db.prepare('INSERT INTO invite_codes (code, created_by) VALUES (?, ?)').run(code, req.user.id);
  res.json({ code });
});

// List unused invite codes (admin/owner only)
router.get('/unused', authMiddleware, (req, res) => {
  if (!req.user?.permissions?.manageUsers && req.user?.role !== 'admin' && !req.user?.is_owner) {
    return res.status(403).json({ message: '无权限' });
  }
  const codes = db.prepare("SELECT id, code, created_at FROM invite_codes WHERE used_by IS NULL ORDER BY created_at DESC").all();
  res.json(codes);
});

export default router;
