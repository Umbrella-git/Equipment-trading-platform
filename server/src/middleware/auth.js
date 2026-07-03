import jwt from 'jsonwebtoken';
import db from '../db.js';

const JWT_SECRET = 'equipment-trading-secret-key-2024';

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: '请先登录' });
  }
  try {
    const token = header.split(' ')[1];
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT role, is_owner, active, permissions FROM users WHERE id = ?').get(payload.id);
    if (!user || user.active === 0) {
      return res.status(403).json({ message: '账户已被注销' });
    }
    req.user = {
      ...payload,
      role: user.role,
      is_owner: user.is_owner || 0,
      permissions: JSON.parse(user.permissions || '{}'),
    };
    next();
  } catch {
    return res.status(401).json({ message: '登录已过期，请重新登录' });
  }
}

export function adminMiddleware(req, res, next) {
  if (req.user?.role !== 'admin' && !req.user?.is_owner) {
    return res.status(403).json({ message: '无权限' });
  }
  next();
}

export function ownerMiddleware(req, res, next) {
  if (!req.user?.is_owner) {
    return res.status(403).json({ message: '仅大老板可操作' });
  }
  next();
}

export { JWT_SECRET };
