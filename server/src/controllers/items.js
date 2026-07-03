import db from '../db.js';
import { generateCode, embedCodeInImage } from '../utils/imageCode.js';
import { notifyReject } from '../utils/wechatNotify.js';
import { checkUploadLimit } from '../utils/uploadLimit.js';

export const CATEGORY_FIELDS = {
  equipment: [
    { key: 'equipType', label: '类型', type: 'select', options: ['匕首','长柄武器','弓','斧','双手钉锤','双手剑','传奇剑','镰刀','魔杖','剑刃戟','长杖','杖','双手斧','聚能器','弩','钉锤','双手镰刀','图腾','盾','戒指','胸甲','头盔','护符','靴子','裤子','手套','连枷'] },
    { key: 'itemPower', label: '物品强度', type: 'number' },
    { key: 'requiredLevel', label: '需求等级', type: 'number' },
    { key: 'dps', label: '每秒伤害', type: 'number' },
    { key: 'armor', label: '护甲值', type: 'number' },
    { key: 'classReq', label: '职业限制', type: 'select', options: ['不限','野蛮人','法师','游侠','德鲁伊','死灵法师'] },
    { key: 'affix1', label: '词缀 1', type: 'text' },
    { key: 'affix2', label: '词缀 2', type: 'text' },
    { key: 'affix3', label: '词缀 3', type: 'text' },
    { key: 'affix4', label: '词缀 4', type: 'text' },
    { key: 'tempering1', label: '回火 1', type: 'text' },
    { key: 'tempering2', label: '回火 2', type: 'text' },
    { key: 'sockets', label: '孔槽', type: 'text' },
    { key: 'quality', label: '品质', type: 'select', options: ['普通','魔法','稀有','传奇','暗金'] },
  ],
  rune: [
    { key: 'runeType', label: '神符类型', type: 'select', options: ['仪式符文','召唤符文'] },
    { key: 'rarity', label: '稀有度', type: 'select', options: ['魔法','稀有','传奇'] },
    { key: 'runeEffect', label: '符文效果', type: 'text' },
    { key: 'offeringCost', label: '所需供品', type: 'number' },
    { key: 'setName', label: '套装名称', type: 'text' },
    { key: 'setBonus', label: '套装属性', type: 'text' },
    { key: 'setProgress', label: '套装进度', type: 'text' },
  ],
  seal: [
    { key: 'sealType', label: '封印类型', type: 'text' },
    { key: 'sealQuality', label: '封印品质', type: 'select', options: ['魔法','稀有','传奇'] },
    { key: 'runeSlots', label: '解锁神符槽位', type: 'text' },
    { key: 'aspectEffect', label: '威能效果', type: 'text' },
    { key: 'setName', label: '套装名称', type: 'text' },
    { key: 'setBonus', label: '套装属性', type: 'text' },
    { key: 'hasRuneSocket', label: '+1神符插槽', type: 'select', options: ['无','有'] },
    { key: 'requiredLevel', label: '需求等级', type: 'number' },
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
  const { category, keyword, status, page = 1, pageSize = 10, dateFrom, dateTo, trash, ids, source, sortBy, sortOrder } = req.query;
  let sql = 'SELECT * FROM items WHERE 1=1';
  const params = [];

  if (trash === '1') { sql += ' AND deleted = 1'; }
  else { sql += ' AND deleted = 0'; }

  if (ids) {
    const idList = ids.split(',').filter(Boolean).map(Number).filter(n => !isNaN(n));
    if (idList.length > 0) { sql += ` AND id IN (${idList.map(() => '?').join(',')})`; params.push(...idList); }
  }
  if (category) { sql += ' AND category = ?'; params.push(category); }
  if (keyword) { sql += ' AND (name LIKE ? OR code LIKE ?)'; params.push(`%${keyword}%`, `%${keyword}%`); }
  if (source) { sql += ' AND source = ?'; params.push(source); }
  if (status) {
    const statuses = status.split(',').filter(Boolean);
    if (statuses.length === 1) { sql += ' AND status = ?'; params.push(statuses[0]); }
    else { sql += ` AND status IN (${statuses.map(() => '?').join(',')})`; params.push(...statuses); }
  }
  if (dateFrom) { sql += ' AND created_at >= ?'; params.push(dateFrom); }
  if (dateTo) { sql += ' AND created_at <= ?'; params.push(dateTo + ' 23:59:59'); }

  const total = db.prepare(`SELECT COUNT(*) as count FROM (${sql})`).get(...params).count;
  const offset = (page - 1) * pageSize;

  const ALLOWED_SORT = ['created_at','approved_at','listed_at','auctioned_at','sold_at','settled_at','id','name','price','status','code'];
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
  const source = req.body.source || req.user?.username || req.user?.code || '';
  let image = req.file ? `/uploads/${req.file.filename}` : (req.body.image || '');
  const propsJson = JSON.stringify(properties || {});
  const result = db.prepare("INSERT INTO items (name, category, price, stock, image, properties, source, note, created_at) VALUES (?,?,?,?,?,?,?,?,datetime('now','localtime'))").run(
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

  // Upload limit check
  const limitCheck = checkUploadLimit(req.user, itemList.length);
  if (!limitCheck.allowed) {
    return res.status(429).json({ message: limitCheck.message, code: 'UPLOAD_LIMIT', used: limitCheck.used, limit: limitCheck.limit });
  }

  const stmt = db.prepare("INSERT INTO items (name, category, price, stock, image, properties, note, status, source, created_at) VALUES (?,?,?,?,?,?,?,?,?,datetime('now','localtime'))");
  const ids = [];
  const userCode = req.user?.code || '';
  const username = req.user?.username || '';
  const tx = db.transaction(() => {
    for (const item of itemList) {
      const props = item.properties || {};
      const note = props.note || item.note || '';
      delete props.note;
      const result = stmt.run(
        item.name, item.category || 'equipment', item.price || 0, item.stock || 1,
        item.image || '', JSON.stringify(props),
        note,
        'pending',
        item.source || username || userCode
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
  if (status === 'approved') tsField = ", approved_at = datetime('now','localtime')";
  if (status === 'listed') tsField = ", listed_at = datetime('now','localtime')";
  if (status === 'sold') tsField = ", sold_at = datetime('now','localtime')";
  if (status === 'settled') tsField = ", settled_at = datetime('now','localtime')";
  if (status === 'auction') tsField = ", auctioned_at = datetime('now','localtime')";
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
      if (Array.isArray(v) && v.length === 0) continue;
      const itemVal = item.properties[k];
      if (itemVal == null) return false;
      if (Array.isArray(v) && Array.isArray(itemVal)) {
        if (!v.every(sv => itemVal.includes(sv))) return false;
      } else if (String(itemVal) !== String(v)) {
        return false;
      }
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

export function sourcesList(req, res) {
  const rows = db.prepare(`
    SELECT DISTINCT i.source, u.username FROM items i
    LEFT JOIN users u ON u.code = i.source
    WHERE i.source != '' AND i.deleted = 0
    ORDER BY i.source
  `).all();
  res.json(rows.map(r => ({ code: r.source, username: r.username || r.source })));
}

export function categoryFields(req, res) {
  res.json(CATEGORY_FIELDS);
}

function jaccard(arr1, arr2) {
  if (!arr1.length && !arr2.length) return 0;
  const s1 = new Set(arr1), s2 = new Set(arr2);
  const intersection = [...s1].filter(x => s2.has(x)).length;
  const union = new Set([...s1, ...s2]).size;
  return union === 0 ? 0 : intersection / union;
}

// ---- Hedonic Pricing Engine ----
// ln(price) = base + Σ(affixContrib) + qualityCoef + powerBonus
// Each equipType is modeled independently.

// 魔法/稀有/传奇基础数值无区别，不做品质折价
// 暗金走同名匹配独立逻辑
const QUALITY_COEF = {
  '普通': -0.20,   // 白装无词缀，轻微贬值
  '魔法': 0,
  '稀有': 0,
  '传奇': 0,
  '暗金': 0,
};

export function priceSuggest(req, res) {
  const item = db.prepare('SELECT * FROM items WHERE id = ? AND deleted = 0').get(req.params.id);
  if (!item) return res.status(404).json({ message: '物品不存在' });

  const props = JSON.parse(item.properties || '{}');
  const cat = item.category;
  const equipType = props.equipType || '';
  const itemPower = Number(props.itemPower) || 0;
  const quality = props.quality || '';
  const attrs = (props.matchedAttrs || []).map(a => a.startsWith('*') ? a.slice(1) : a);
  const isUnique = quality === '暗金';

  // Build a simple median-based response from any set of reference items
  function degradedResponse(refs, method, note) {
    const prices = refs.map(r => r.price).sort((a, b) => a - b);
    const logPrices = refs.map(r => Math.log(r.price));
    const lnMed = median(logPrices);
    const p10 = prices[Math.floor(prices.length * 0.1)] || prices[0];
    const p90 = prices[Math.floor(prices.length * 0.9)] || prices[prices.length - 1];
    const suggested = Math.round(Math.exp(lnMed));
    const samples = refs.slice(0, 5).map(r => ({
      id: r.id, name: r.name, price: r.price, image: r.image,
      similarity: Math.max(0, Math.round(100 - Math.abs(Math.log(r.price) - lnMed) * 40)),
    }));
    return res.json({
      sufficient: true, suggested, range: [p10, p90], count: refs.length, samples,
      method, basePrice: suggested, equipType,
      ...(note ? { note } : {}),
    });
  }

  // Fetch all eligible reference items once
  const allRefs = db.prepare(`
    SELECT * FROM items WHERE price > 0 AND id != ? AND deleted = 0
    AND status IN ('sold','settled','listed','auction','approved')
  `).all(item.id);

  // ---- 暗金：同名优先 ----
  if (isUnique) {
    const sameName = allRefs.filter(r => r.category === cat && r.name === item.name);
    if (sameName.length > 0) {
      const note = sameName.length < 3 ? '同名暗金样本较少，仅供参考' : null;
      return degradedResponse(sameName, 'named-unique', note);
    }
    // No same-name match → fall through to type/category logic below
  }

  // ---- Same equipType (equipment category only) ----
  const sameType = allRefs.filter(r => {
    if (r.category !== 'equipment') return false;
    const rp = JSON.parse(r.properties || '{}');
    return rp.equipType === equipType;
  });

  // ---- Full Hedonic Model (sameType ≥ 5) ----
  if (sameType.length >= 5) {
    const typeLogPrices = sameType.map(r => Math.log(r.price));
    const lnBase = median(typeLogPrices);

    const affixContrib = {};
    const affixCounts = {};
    for (const ref of sameType) {
      const rp = JSON.parse(ref.properties || '{}');
      const rAttrs = (rp.matchedAttrs || []).map(a => a.startsWith('*') ? a.slice(1) : a);
      for (const a of new Set(rAttrs)) {
        affixCounts[a] = (affixCounts[a] || 0) + 1;
      }
    }
    for (const [a, cnt] of Object.entries(affixCounts)) {
      if (cnt < 3) continue;
      const withAffix = sameType.filter(r => {
        const rp = JSON.parse(r.properties || '{}');
        const rAttrs = (rp.matchedAttrs || []).map(x => x.startsWith('*') ? x.slice(1) : x);
        return rAttrs.includes(a);
      });
      if (withAffix.length < 3) continue;
      const lnWith = withAffix.reduce((s, r) => s + Math.log(r.price), 0) / withAffix.length;
      affixContrib[a] = lnWith - lnBase;
    }

    const typePowers = sameType.map(r => {
      const rp = JSON.parse(r.properties || '{}');
      return Number(rp.itemPower) || 0;
    }).filter(p => p > 0);
    const avgTypePower = typePowers.length > 0 ? typePowers.reduce((a, b) => a + b, 0) / typePowers.length : itemPower;

    let lnEstimate = lnBase;
    const affixDetails = [];
    for (const a of attrs) {
      const contrib = affixContrib[a];
      if (contrib !== undefined) {
        lnEstimate += contrib;
        affixDetails.push({ affix: a, value: Math.round(Math.exp(lnBase + contrib)), impact: Math.round(contrib * 100) });
      }
    }

    const qCoef = QUALITY_COEF[quality] || 0;
    lnEstimate += qCoef;

    if (itemPower > 0 && avgTypePower > 0) {
      lnEstimate += ((itemPower - avgTypePower) / 10) * 0.03;
    }

    const suggested = Math.round(Math.exp(lnEstimate));
    const refPrices = sameType.map(r => r.price).sort((a, b) => a - b);
    const p10 = refPrices[Math.floor(refPrices.length * 0.1)];
    const p90 = refPrices[Math.floor(refPrices.length * 0.9)];

    const scoredRefs = sameType.map(r => ({
      ...r,
      _dist: Math.abs(Math.log(r.price) - lnEstimate),
    }));
    scoredRefs.sort((a, b) => a._dist - b._dist);
    const samples = scoredRefs.slice(0, 5).map(r => ({
      id: r.id, name: r.name, price: r.price, image: r.image,
      similarity: Math.max(0, Math.round(100 - r._dist * 40)),
    }));

    return res.json({
      sufficient: true, suggested, range: [p10, p90], count: sameType.length,
      samples, method: 'hedonic', basePrice: Math.round(Math.exp(lnBase)),
      affixDetails: affixDetails.sort((a, b) => b.impact - a.impact), equipType,
    });
  }

  // ---- Degradation ladder ----
  // Level 1: same equipType with few samples (1-4)
  if (sameType.length >= 1) {
    const note = sameType.length < 3 ? '同类型样本较少，仅供参考' : '同类型已定价物品不足5条，使用中位数参考';
    return degradedResponse(sameType, 'degraded-median', note);
  }

  // Level 2: fall back to same category (no equipType match or equipType missing)
  const sameCat = allRefs.filter(r => r.category === cat);
  if (sameCat.length >= 1) {
    let note;
    if (!equipType) note = '未识别装备类型，使用同类目数据参考';
    else note = `「${equipType}」无同类型参考，使用同类目数据`;
    if (sameCat.length < 3) note += '，样本较少仅供参考';
    return degradedResponse(sameCat, 'degraded-median', note);
  }

  // Level 3: truly no data
  return res.json({ sufficient: false, message: '暂无任何已定价参考数据' });
}

function median(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
