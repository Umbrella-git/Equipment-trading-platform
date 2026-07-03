import db from '../db.js';
import bcrypt from 'bcryptjs';
import { isValidUsername, isValidPassword, isSafeString } from '../utils/validate.js';

const DEFAULT_PERMS = {
  admin: { upload: true, view: { source: true, price: true, status: true }, edit: true, delete: true, manageUsers: true },
  user: { upload: true, view: { source: false, price: false, status: false }, edit: false, delete: false, manageUsers: false },
};

export function list(req, res) {
  const { keyword, page = 1, pageSize = 10 } = req.query;
  let sql = `SELECT u.id, u.username, u.code, u.role, u.is_owner, u.daily_upload_limit, u.active, u.created_at, u.permissions, ic.code AS invite_code
    FROM users u LEFT JOIN invite_codes ic ON ic.used_by = u.id
    WHERE u.is_owner = 0`;
  const params = [];
  if (keyword) {
    sql += ' AND (u.username LIKE ? OR u.code LIKE ? OR ic.code LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  const total = db.prepare(`SELECT COUNT(*) as count FROM (${sql})`).get(...params).count;
  const offset = (page - 1) * pageSize;
  sql += ' ORDER BY u.created_at DESC LIMIT ? OFFSET ?';
  params.push(String(pageSize), String(offset));

  const list = db.prepare(sql).all(...params).map(u => ({
    ...u,
    is_owner: u.is_owner || 0,
    active: u.active ?? 1,
    invite_code: u.invite_code || '',
    permissions: JSON.parse(u.permissions || '{}'),
  }));
  res.json({ list, total, page: Number(page), pageSize: Number(pageSize) });
}

export function update(req, res) {
  const { id } = req.params;
  const { role, permissions, daily_upload_limit } = req.body;
  const caller = req.user;

  const target = db.prepare('SELECT id, is_owner, role FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ message: '用户不存在' });

  if (target.is_owner && !caller.is_owner) {
    return res.status(403).json({ message: '无权修改超级管理员' });
  }
  if (target.role === 'admin' && !caller.is_owner && String(caller.id) !== String(id)) {
    return res.status(403).json({ message: '管理员之间不能互操作' });
  }

  if (role) {
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
    const defaults = role === 'admin' ? DEFAULT_PERMS.admin : DEFAULT_PERMS.user;
    db.prepare('UPDATE users SET permissions = ? WHERE id = ?').run(JSON.stringify(defaults), id);
  } else if (permissions) {
    db.prepare('UPDATE users SET permissions = ? WHERE id = ?').run(JSON.stringify(permissions), id);
  }

  if (daily_upload_limit !== undefined) {
    const limit = Math.max(0, Math.min(999, Number(daily_upload_limit) || 0));
    db.prepare('UPDATE users SET daily_upload_limit = ? WHERE id = ?').run(limit, id);
  }

  res.json({ message: '更新成功' });
}

export function remove(req, res) {
  const { id } = req.params;
  const caller = req.user;

  if (String(caller.id) === String(id)) {
    return res.status(400).json({ message: '不能删除自己的账户' });
  }

  const target = db.prepare('SELECT id, code, is_owner, role FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ message: '用户不存在' });

  if (target.is_owner) {
    return res.status(403).json({ message: '超级管理员不可删除' });
  }
  if (target.role === 'admin' && !caller.is_owner) {
    return res.status(403).json({ message: '不能删除管理员账户' });
  }

  const code = target.code || '';
  db.prepare('DELETE FROM invite_codes WHERE used_by = ?').run(id);
  if (code) db.prepare("UPDATE items SET source = '' WHERE source = ?").run(code);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ message: '已删除' });
}

export function create(req, res) {
  const { username, password } = req.body;

  if (!username || !isValidUsername(username) || !isSafeString(username)) {
    return res.status(400).json({ message: '用户名需2-30位字母/数字/中文/下划线' });
  }
  if (!password || !isValidPassword(password)) {
    return res.status(400).json({ message: '密码需6-128位，不含空格' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) {
    return res.status(400).json({ message: '用户名已存在' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const perms = JSON.stringify(DEFAULT_PERMS.user);
  const result = db.prepare('INSERT INTO users (username, password, permissions) VALUES (?,?,?)').run(username, hash, perms);
  const id = result.lastInsertRowid;
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(id).padStart(4, '0');
  db.prepare('UPDATE users SET code = ? WHERE id = ?').run(`U-${yy}${mm}${dd}-${seq}`, id);
  res.json({ message: '用户创建成功' });
}
