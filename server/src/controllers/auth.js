import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import { JWT_SECRET } from '../middleware/auth.js';

export function register(req, res) {
  const { username, password, phone, address } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: '用户名和密码不能为空' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) {
    return res.status(400).json({ message: '用户名已存在' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare('INSERT INTO users (username, password, phone, address) VALUES (?,?,?,?)').run(username, hash, phone || '', address || '');
  const token = jwt.sign({ id: result.lastInsertRowid, username, role: 'user', permissions: {} }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: result.lastInsertRowid, username, role: 'user', permissions: {} } });
}

export function login(req, res) {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(400).json({ message: '用户名或密码错误' });
  }
  const permissions = JSON.parse(user.permissions || '{}');
  const token = jwt.sign({ id: user.id, username: user.username, role: user.role, permissions }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, username: user.username, role: user.role, permissions } });
}

export function me(req, res) {
  const user = db.prepare('SELECT id, username, role, phone, address, created_at, permissions FROM users WHERE id = ?').get(req.user.id);
  if (user) user.permissions = JSON.parse(user.permissions || '{}');
  res.json(user);
}
