import db from '../db.js';

export function getAll(req, res) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const config = {};
  rows.forEach(r => { config[r.key] = r.value; });
  res.json(config);
}

export function update(req, res) {
  const updates = req.body;
  if (!updates || typeof updates !== 'object') return res.status(400).json({ message: '请提供配置数据' });
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  const tx = db.transaction(() => {
    for (const [key, value] of Object.entries(updates)) {
      stmt.run(key, String(value));
    }
  });
  tx();
  res.json({ message: '配置已更新' });
}
