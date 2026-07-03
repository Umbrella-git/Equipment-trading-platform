import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import { JWT_SECRET } from '../middleware/auth.js';
import { sanitize, isValidUsername, isValidPassword, isSafeString } from '../utils/validate.js';

const DEFAULT_PERMS = {
  admin: { upload: true, view: { source: true, price: true, status: true }, edit: true, delete: true, manageUsers: true },
  user: { upload: true, view: { source: false, price: false, status: false }, edit: false, delete: false, manageUsers: false },
};

export function register(req, res) {
  const { username, password, inviteCode } = req.body;

  // Validate username
  if (!username || !isValidUsername(username)) {
    return res.status(400).json({ message: '用户名需2-30位字母/数字/中文/下划线' });
  }
  if (!isSafeString(username)) {
    return res.status(400).json({ message: '用户名包含非法字符' });
  }

  // Validate password
  if (!password || !isValidPassword(password)) {
    return res.status(400).json({ message: '密码需6-128位，不含空格' });
  }

  // Validate invite code
  if (!inviteCode || typeof inviteCode !== 'string' || inviteCode.trim().length === 0) {
    return res.status(400).json({ message: '请输入邀请码' });
  }

  const invite = db.prepare('SELECT id, code FROM invite_codes WHERE code = ? AND used_by IS NULL').get(inviteCode.trim().toUpperCase());
  if (!invite) {
    return res.status(400).json({ message: '邀请码无效或已被使用' });
  }

  // Check username exists
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) {
    return res.status(400).json({ message: '用户名已存在' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const role = 'user';
  const perms = JSON.stringify(DEFAULT_PERMS[role]);
  const result = db.prepare('INSERT INTO users (username, password, permissions) VALUES (?,?,?)').run(username, hash, perms);
  const id = result.lastInsertRowid;
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(id).padStart(4, '0');
  const code = `U-${yy}${mm}${dd}-${seq}`;
  db.prepare('UPDATE users SET code = ? WHERE id = ?').run(code, id);
  db.prepare('UPDATE invite_codes SET used_by = ? WHERE id = ?').run(id, invite.id);
  const token = jwt.sign({ id, username, code, role, permissions: DEFAULT_PERMS[role] }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id, username, code, role, inviteCode: invite.code, permissions: DEFAULT_PERMS[role] } });
}

export function login(req, res) {
  const { username, password } = req.body;

  if (!username || !isSafeString(username)) {
    return res.status(400).json({ message: '用户名包含非法字符' });
  }
  if (!password || !isValidPassword(password)) {
    return res.status(400).json({ message: '密码格式不正确' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(400).json({ message: '用户名或密码错误' });
  }
  if (user.active === 0) {
    return res.status(403).json({ message: '该账户已被注销' });
  }
  const permissions = JSON.parse(user.permissions || '{}');

  const invite = db.prepare('SELECT code FROM invite_codes WHERE used_by = ?').get(user.id);

  const token = jwt.sign({ id: user.id, username: user.username, code: user.code, role: user.role, is_owner: user.is_owner || 0, permissions }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, username: user.username, code: user.code, role: user.role, is_owner: user.is_owner || 0, inviteCode: invite?.code || '', permissions } });
}

export function changePassword(req, res) {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ message: '请填写旧密码和新密码' });
  }
  if (!isValidPassword(newPassword)) {
    return res.status(400).json({ message: '新密码需6-128位，不含空格' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(oldPassword, user.password)) {
    return res.status(400).json({ message: '旧密码错误' });
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, req.user.id);
  res.json({ ok: true });
}

export function me(req, res) {
  const user = db.prepare('SELECT id, username, code, role, is_owner, active, created_at, daily_upload_limit, permissions FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ message: '用户不存在' });
  if (user.active === 0) return res.status(403).json({ message: '账户已被注销' });
  user.is_owner = user.is_owner || 0;
  user.permissions = JSON.parse(user.permissions || '{}');

  const invite = db.prepare('SELECT code FROM invite_codes WHERE used_by = ?').get(user.id);
  user.inviteCode = invite?.code || '';

  res.json(user);
}
