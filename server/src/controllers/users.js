import db from '../db.js';

export function list(req, res) {
  const { keyword, page = 1, pageSize = 10 } = req.query;
  let sql = 'SELECT id, username, role, phone, address, created_at, permissions FROM users WHERE 1=1';
  const params = [];
  if (keyword) { sql += ' AND username LIKE ?'; params.push(`%${keyword}%`); }

  const total = db.prepare(`SELECT COUNT(*) as count FROM (${sql})`).get(...params).count;
  const offset = (page - 1) * pageSize;
  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(String(pageSize), String(offset));

  const list = db.prepare(sql).all(...params).map(u => ({ ...u, permissions: JSON.parse(u.permissions || '{}') }));
  res.json({ list, total, page: Number(page), pageSize: Number(pageSize) });
}

export function update(req, res) {
  const { id } = req.params;
  const { role, permissions } = req.body;
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ message: '用户不存在' });

  if (role) db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
  if (permissions) db.prepare('UPDATE users SET permissions = ? WHERE id = ?').run(JSON.stringify(permissions), id);

  res.json({ message: '更新成功' });
}
