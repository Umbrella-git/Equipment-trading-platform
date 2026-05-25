import db from '../db.js';
import { generateCode, embedCodeInImage } from '../utils/imageCode.js';
import { notifyReject } from '../utils/wechatNotify.js';

export const CATEGORY_FIELDS = {
  equipment: [
    { key: 'slot', label: '装备部位', type: 'select', options: ['头盔','胸甲','手套','裤子','靴子','武器','副手','戒指','护身符'] },
    { key: 'itemPower', label: '物品强度', type: 'number' },
    { key: 'requiredLevel', label: '需求等级', type: 'number' },
    { key: 'dps', label: '每秒伤害', type: 'number' },
    { key: 'armor', label: '护甲值', type: 'number' },
    { key: 'classReq', label: '职业限制', type: 'select', options: ['不限','野蛮人','法师','游侠','德鲁伊','死灵法师'] },
    { key: 'affix1', label: '词缀 1', type: 'text' },
    { key: 'affix2', label: '词缀 2', type: 'text' },
    { key: 'affix3', label: '词缀 3', type: 'text' },
    { key: 'affix4', label: '词缀 4', type: 'text' },
    { key: 'tempering1', label: '回火词缀 1', type: 'text' },
    { key: 'tempering2', label: '回火词缀 2', type: 'text' },
    { key: 'aspectName', label: '威能名称', type: 'text' },
    { key: 'aspectEffect', label: '威能效果', type: 'text' },
    { key: 'sockets', label: '孔槽', type: 'text' },
    { key: 'quality', label: '品质', type: 'select', options: ['普通','魔法','稀有','传奇'] },
  ],
  unique: [
    { key: 'slot', label: '装备部位', type: 'select', options: ['头盔','胸甲','手套','裤子','靴子','武器','副手','戒指','护身符'] },
    { key: 'itemPower', label: '物品强度', type: 'number' },
    { key: 'requiredLevel', label: '需求等级', type: 'number' },
    { key: 'dps', label: '每秒伤害', type: 'number' },
    { key: 'armor', label: '护甲值', type: 'number' },
    { key: 'classReq', label: '职业限制', type: 'select', options: ['不限','野蛮人','法师','游侠','德鲁伊','死灵法师'] },
    { key: 'affix1', label: '词缀 1', type: 'text' },
    { key: 'affix2', label: '词缀 2', type: 'text' },
    { key: 'affix3', label: '词缀 3', type: 'text' },
    { key: 'affix4', label: '词缀 4', type: 'text' },
    { key: 'uniquePowerName', label: '暗金威能', type: 'text' },
    { key: 'uniquePowerEffect', label: '暗金威能效果', type: 'text' },
    { key: 'isMythic', label: '神话暗金', type: 'select', options: ['否','是'] },
    { key: 'sockets', label: '孔槽', type: 'text' },
  ],
  rune: [
    { key: 'runeType', label: '神符类型', type: 'select', options: ['仪式符文','召唤符文'] },
    { key: 'runeEffect', label: '符文效果', type: 'text' },
    { key: 'rarity', label: '稀有度', type: 'select', options: ['魔法','稀有','传奇'] },
    { key: 'offeringCost', label: '所需供品', type: 'number' },
    { key: 'acquisition', label: '获得方式', type: 'text' },
  ],
  aspect: [
    { key: 'aspectCategory', label: '威能类别', type: 'select', options: ['攻击','防御','通用','资源','机动'] },
    { key: 'imprintSlots', label: '可刻印部位', type: 'text' },
    { key: 'aspectEffect', label: '威能效果', type: 'text' },
    { key: 'isMaxRoll', label: '是否满变', type: 'select', options: ['否','是'] },
    { key: 'valueRange', label: '数值范围', type: 'text' },
  ],
  other: [
    { key: 'itemType', label: '物品类型', type: 'select', options: ['宝石','骷髅','材料','药水','钥匙','消耗品','其他'] },
    { key: 'stackCount', label: '堆叠数量', type: 'number' },
    { key: 'itemDesc', label: '物品描述', type: 'text' },
  ],
};

// Valid status transitions
const TRANSITIONS = {
  pending: ['approved', 'rejected'],
  rejected: ['approved'],
  approved: ['listed', 'auction', 'rejected'],
  listed: ['approved', 'sold'],
  auction: ['approved', 'sold'],
  sold: ['settled'],
  settled: [],
};

// List items with filters
export function list(req, res) {
  const { category, keyword, status, page = 1, pageSize = 10, dateFrom, dateTo, trash, ids, sortBy, sortOrder } = req.query;
  let sql = 'SELECT * FROM items WHERE 1=1';
  const params = [];

  if (trash === '1') { sql += ' AND deleted = 1'; }
  else { sql += ' AND deleted = 0'; }

  if (ids) {
    const idList = ids.split(',').filter(Boolean).map(Number).filter(n => !isNaN(n));
    if (idList.length > 0) { sql += ` AND id IN (${idList.map(() => '?').join(',')})`; params.push(...idList); }
  }
  if (category) { sql += ' AND category = ?'; params.push(category); }
  if (keyword) { sql += ' AND name LIKE ?'; params.push(`%${keyword}%`); }
  if (status) {
    const statuses = status.split(',').filter(Boolean);
    if (statuses.length === 1) { sql += ' AND status = ?'; params.push(statuses[0]); }
    else { sql += ` AND status IN (${statuses.map(() => '?').join(',')})`; params.push(...statuses); }
  }
  if (dateFrom) { sql += ' AND created_at >= ?'; params.push(dateFrom); }
  if (dateTo) { sql += ' AND created_at <= ?'; params.push(dateTo + ' 23:59:59'); }

  const total = db.prepare(`SELECT COUNT(*) as count FROM (${sql})`).get(...params).count;
  const offset = (page - 1) * pageSize;

  const ALLOWED_SORT = ['created_at','approved_at','listed_at','auctioned_at','sold_at','settled_at','id','name','price','status'];
  const col = ALLOWED_SORT.includes(sortBy) ? sortBy : 'approved_at';
  const dir = sortOrder === 'asc' ? 'ASC' : 'DESC';
  sql += ` ORDER BY ${col} ${dir} LIMIT ? OFFSET ?`;
  params.push(String(pageSize), String(offset));

  const list = db.prepare(sql).all(...params).map(row => ({
    ...row,
    properties: JSON.parse(row.properties || '{}'),
  }));
  res.json({ list, total, page: Number(page), pageSize: Number(pageSize) });
}

export function detail(req, res) {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ message: '物品不存在' });
  item.properties = JSON.parse(item.properties || '{}');
  res.json(item);
}

// Create single item
export async function create(req, res) {
  const { name, category, price, stock, properties, note } = req.body;
  const source = req.body.source || req.user?.username || '';
  let image = req.file ? `/uploads/${req.file.filename}` : (req.body.image || '');
  const propsJson = JSON.stringify(properties || {});
  const result = db.prepare('INSERT INTO items (name, category, price, stock, image, properties, source, note) VALUES (?,?,?,?,?,?,?,?)').run(
    name || '未命名物品', category || 'equipment', price || 0, stock || 1, image, propsJson, source, note || ''
  );
  const id = result.lastInsertRowid;
  const code = generateCode(id);
  if (image) {
    try {
      const codedPath = await embedCodeInImage(image, code);
      const newImage = codedPath.replace(/\\/g, '/').split('/uploads/').pop();
      image = `/uploads/${newImage}`;
    } catch (e) { /* keep original image if watermark fails */ }
  }
  db.prepare('UPDATE items SET code = ?, image = ? WHERE id = ?').run(code, image, id);
  res.status(201).json({ id, code, message: '创建成功' });
}

// Batch import (after OCR confirmation)
export async function batchCreate(req, res) {
  const { items: itemList } = req.body;
  if (!itemList || !Array.isArray(itemList) || itemList.length === 0) {
    return res.status(400).json({ message: '请提供物品数据' });
  }
  const stmt = db.prepare('INSERT INTO items (name, category, price, stock, image, properties, status, source) VALUES (?,?,?,?,?,?,?,?)');
  const ids = [];
  const username = req.user?.username || '';
  const tx = db.transaction(() => {
    for (const item of itemList) {
      const result = stmt.run(
        item.name, item.category || 'equipment', item.price || 0, item.stock || 1,
        item.image || '', JSON.stringify(item.properties || '{}'),
        'pending',
        item.source || username
      );
      ids.push({ id: result.lastInsertRowid, image: item.image || '' });
    }
  });
  tx();

  for (let i = 0; i < ids.length; i++) {
    const { id, image } = ids[i];
    const code = generateCode(id);
    let newImage = image;
    if (image) {
      try {
        const codedPath = await embedCodeInImage(image, code);
        newImage = `/uploads/${codedPath.replace(/\\/g, '/').split('/uploads/').pop()}`;
      } catch (e) { /* keep original */ }
    }
    db.prepare('UPDATE items SET code = ?, image = ? WHERE id = ?').run(code, newImage, id);
  }

  res.status(201).json({ ids: ids.map(x => x.id), message: `成功入库 ${ids.length} 条记录` });
}

// Update item
export async function update(req, res) {
  const perms = req.user?.role === 'admin' ? { edit: true } : (req.user?.permissions || {});
  if (!perms.edit) return res.status(403).json({ message: '无修改权限' });

  const { name, category, price, stock, status, properties, source, note } = req.body;
  const existing = db.prepare('SELECT image, status, code, name, source FROM items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ message: '物品不存在' });

  if (status && status !== existing.status) {
    const allowed = TRANSITIONS[existing.status] || [];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: `状态流转非法：不可从「${existing.status}」变更为「${status}」` });
    }
  }

  let image = req.file ? `/uploads/${req.file.filename}` : (existing ? existing.image : '');
  let code = existing.code || '';
  // If new image uploaded, embed code in it
  if (req.file && image) {
    if (!code) code = generateCode(req.params.id);
    try {
      const codedPath = await embedCodeInImage(image, code);
      image = `/uploads/${codedPath.replace(/\\/g, '/').split('/uploads/').pop()}`;
    } catch (e) { /* keep original */ }
  }

  const propsJson = JSON.stringify(properties || {});

  const tsFields = [];
  if (status !== existing.status) {
    if (status === 'approved') { tsFields.push('approved_at = datetime(\'now\')'); }
    if (status === 'listed') { tsFields.push('listed_at = datetime(\'now\')'); }
    if (status === 'sold') { tsFields.push('sold_at = datetime(\'now\')'); }
    if (status === 'settled') { tsFields.push('settled_at = datetime(\'now\')'); }
    if (status === 'auction') { tsFields.push('auctioned_at = datetime(\'now\')'); }
  }

  const tsSQL = tsFields.length > 0 ? ', ' + tsFields.join(', ') : '';
  db.prepare(`UPDATE items SET name=?, category=?, price=?, stock=?, image=?, status=?, properties=?, source=?, note=?, code=?${tsSQL} WHERE id=?`).run(
    name, category || 'equipment', price, stock, image, status || 'pending', propsJson, source || '', note || '', code, req.params.id
  );
  if (status === 'rejected') {
    notifyReject([{ name: name || existing.name, code, source: source || existing.source }]);
  }
  res.json({ message: '更新成功' });
}

// Batch update status
export function batchStatus(req, res) {
  const perms = req.user?.role === 'admin' ? { edit: true } : (req.user?.permissions || {});
  if (!perms.edit) return res.status(403).json({ message: '无修改权限' });

  const { ids, status } = req.body;
  if (!ids || !Array.isArray(ids) || !status) {
    return res.status(400).json({ message: '请提供 ids 和 status' });
  }

  // Validate all items can transition to the new status
  const items = db.prepare(`SELECT id, status, name, code, source FROM items WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  for (const item of items) {
    const allowed = TRANSITIONS[item.status] || [];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: `物品 #${item.id} 状态流转非法：不可从「${item.status}」变更为「${status}」` });
    }
  }

  let tsField = '';
  if (status === 'approved') tsField = ", approved_at = datetime('now')";
  if (status === 'listed') tsField = ", listed_at = datetime('now')";
  if (status === 'sold') tsField = ", sold_at = datetime('now')";
  if (status === 'settled') tsField = ", settled_at = datetime('now')";
  if (status === 'auction') tsField = ", auctioned_at = datetime('now')";
  const stmt = db.prepare(`UPDATE items SET status = ?${tsField} WHERE id = ?`);
  const tx = db.transaction(() => { for (const id of ids) stmt.run(status, id); });
  tx();
  if (status === 'rejected') {
    notifyReject(items);
  }
  res.json({ message: `已将 ${ids.length} 条标记为${status}` });
}

// Soft delete — moves to trash
export function remove(req, res) {
  const perms = req.user?.role === 'admin' ? { delete: true } : (req.user?.permissions || {});
  if (!perms.delete) return res.status(403).json({ message: '无删除权限' });
  db.prepare('UPDATE items SET deleted = 1 WHERE id = ?').run(req.params.id);
  res.json({ message: '已移入回收站' });
}

// Permanent delete from trash
export function permanentDelete(req, res) {
  const perms = req.user?.role === 'admin' ? { delete: true } : (req.user?.permissions || {});
  if (!perms.delete) return res.status(403).json({ message: '无删除权限' });
  db.prepare('DELETE FROM items WHERE id = ? AND deleted = 1').run(req.params.id);
  res.json({ message: '已彻底删除' });
}

// Restore from trash
export function restore(req, res) {
  db.prepare('UPDATE items SET deleted = 0, restored = 1 WHERE id = ?').run(req.params.id);
  res.json({ message: '已恢复' });
}

export function stats(req, res) {
  const { category, trash, status } = req.query;
  const deleted = trash === '1' ? '1' : '0';
  const catFilter = category ? ` AND category = '${category.replace(/'/g, "''")}'` : '';
  let statusFilter = '';
  if (status) {
    const statuses = status.split(',').filter(Boolean);
    if (statuses.length === 1) { statusFilter = ` AND status = '${statuses[0]}'`; }
    else { statusFilter = ` AND status IN (${statuses.map(s => `'${s}'`).join(',')})`; }
  }
  const baseWhere = `deleted = ${deleted}${catFilter}${statusFilter}`;
  const dbCount = (sql) => db.prepare(sql).get().count;
  const byCategory = {};
  db.prepare(`SELECT category, COUNT(*) as count FROM items WHERE ${baseWhere} GROUP BY category`).all().forEach(r => { byCategory[r.category] = r.count; });
  res.json({
    total: dbCount(`SELECT COUNT(*) as count FROM items WHERE ${baseWhere}`),
    pending: dbCount(`SELECT COUNT(*) as count FROM items WHERE ${baseWhere} AND status = 'pending'`),
    approved: dbCount(`SELECT COUNT(*) as count FROM items WHERE ${baseWhere} AND status = 'approved'`),
    rejected: dbCount(`SELECT COUNT(*) as count FROM items WHERE ${baseWhere} AND status = 'rejected'`),
    listed: dbCount(`SELECT COUNT(*) as count FROM items WHERE ${baseWhere} AND status = 'listed'`),
    sold: dbCount(`SELECT COUNT(*) as count FROM items WHERE ${baseWhere} AND status = 'sold'`),
    settled: dbCount(`SELECT COUNT(*) as count FROM items WHERE ${baseWhere} AND status = 'settled'`),
    auction: dbCount(`SELECT COUNT(*) as count FROM items WHERE ${baseWhere} AND status = 'auction'`),
    trash: dbCount(`SELECT COUNT(*) as count FROM items WHERE deleted = 1`),
    categories: dbCount(`SELECT COUNT(DISTINCT category) as count FROM items WHERE deleted = ${deleted}`),
    users: dbCount('SELECT COUNT(*) as count FROM users'),
    byCategory,
  });
}

// Exact-match search by category + properties
export function searchByProps(req, res) {
  const { category, properties } = req.body;
  if (!category || !properties) return res.status(400).json({ message: '缺少 category 或 properties 参数' });

  const rows = db.prepare('SELECT * FROM items WHERE category = ? AND deleted = 0').all(category);
  const parsed = rows.map(r => ({ ...r, properties: JSON.parse(r.properties || '{}') }));

  const matched = parsed.filter(item => {
    for (const [k, v] of Object.entries(properties)) {
      if (!v || v === '' || v === '0') continue;
      const itemVal = item.properties[k];
      if (itemVal == null || String(itemVal) !== String(v)) return false;
    }
    return true;
  });

  if (matched.length === 0) {
    return res.json({ found: false, message: '未找到匹配的物品记录' });
  }
  res.json({ found: true, items: matched });
}

export function lookupByCode(req, res) {
  const item = db.prepare('SELECT * FROM items WHERE code = ? AND deleted = 0').get(req.params.code);
  if (!item) return res.status(404).json({ found: false, message: '未找到对应装备' });
  item.properties = JSON.parse(item.properties || '{}');
  res.json({ found: true, item });
}

export function categoryFields(req, res) {
  res.json(CATEGORY_FIELDS);
}
