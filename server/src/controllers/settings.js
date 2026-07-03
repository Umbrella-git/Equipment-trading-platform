import db from '../db.js';
import { encrypt, decrypt, mask, SENSITIVE_KEYS } from '../utils/crypto.js';

const OWNER_KEYS = ['ocr_provider', 'ocr_api_key', 'ocr_secret_key', 'ocr_api_url', 'ocr_model', 'ocr_mode'];

export function getAll(req, res) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const config = {};
  const isOwner = req.user?.is_owner;
  rows.forEach(r => {
    if (!isOwner && OWNER_KEYS.includes(r.key)) return;
    if (isOwner && SENSITIVE_KEYS.includes(r.key)) {
      config[r.key] = mask(r.value);
      return;
    }
    config[r.key] = r.value;
  });
  res.json(config);
}

export function update(req, res) {
  const updates = req.body;
  if (!updates || typeof updates !== 'object') return res.status(400).json({ message: '请提供配置数据' });

  const isOwner = req.user?.is_owner;
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  const tx = db.transaction(() => {
    for (const [key, value] of Object.entries(updates)) {
      if (!isOwner && OWNER_KEYS.includes(key)) continue;
      let v = String(value);
      if (SENSITIVE_KEYS.includes(key)) {
        if (value === mask(db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value || '')) {
          continue;
        }
        v = encrypt(value);
      }
      stmt.run(key, v);
    }
  });
  tx();
  res.json({ message: '配置已更新' });
}
