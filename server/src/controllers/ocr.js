import db from '../db.js';
import path from 'path';
import fs from 'fs';
import { decrypt } from '../utils/crypto.js';
import { UPLOADS_DIR, DATA_DIR } from '../utils/paths.js';

// ---- Data files ----
let ATTRS = [];
let RUNE_SETS = [];
let ATTR_CONFIG = {};
let PARSED_ATTRS = [];

function parseAttr(attr) {
  const isStarred = attr.startsWith('*');
  const cleaned = isStarred ? attr.slice(1) : attr;
  const segments = cleaned.split(/[:：]/).filter(Boolean);
  const hasPrefix = segments.length > 1 && segments[0].length >= 2;
  const mainPart = hasPrefix ? segments.slice(1).join('') : segments[0];
  const baseAttr = mainPart;
  const kwRegex = buildKeywordRegex(baseAttr);
  return {
    raw: attr,
    mainPart,
    baseAttr,
    keywordRegex: kwRegex,
    fullRegex: hasPrefix ? buildKeywordRegex(mainPart) : null,
    prefix: hasPrefix ? segments[0] : '',
    prefixRegex: hasPrefix && kwRegex ? buildKeywordRegex(segments[0]) : null,
    isStarred,
    baseLength: baseAttr.length
  };
}

function loadData() {
  try {
    ATTRS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'attributes.json'), 'utf8'));
    PARSED_ATTRS = ATTRS.map(parseAttr).filter(p => p.keywordRegex).sort((a, b) => b.baseLength - a.baseLength);
  } catch (e) { ATTRS = []; PARSED_ATTRS = []; }
  try {
    RUNE_SETS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'runeSets.json'), 'utf8'));
  } catch (e) { RUNE_SETS = []; }
  try {
    ATTR_CONFIG = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'attributeConfig.json'), 'utf8'));
  } catch (e) { ATTR_CONFIG = {}; }
}
loadData();

function reloadData() { loadData(); }

// ---- Baidu access token ----
let baiduAccessToken = null;
let baiduTokenExpiry = 0;

async function getBaiduToken() {
  if (baiduAccessToken && Date.now() < baiduTokenExpiry) return baiduAccessToken;

  const apiKey = decrypt(db.prepare("SELECT value FROM settings WHERE key = 'ocr_api_key'").get()?.value || '');
  const secretKey = decrypt(db.prepare("SELECT value FROM settings WHERE key = 'ocr_secret_key'").get()?.value || '');
  if (!apiKey || !secretKey) throw new Error('百度OCR API Key 或 Secret Key 未配置');

  const resp = await fetch(`https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${apiKey}&client_secret=${secretKey}`);
  const data = await resp.json();
  if (data.error) throw new Error(`百度Token获取失败: ${data.error_description || data.error}`);

  baiduAccessToken = data.access_token;
  baiduTokenExpiry = Date.now() + (data.expires_in - 3600) * 1000;
  return baiduAccessToken;
}

// ---- Category detection ----
const CATEGORY_PATTERNS = [
  { key: 'seal', patterns: ['封印', '神符槽位', '神符插槽', '赫拉迪姆'] },
  { key: 'rune', patterns: ['符文', '神符', '套装符文', '仪式符文', '召唤符文'] },
];

const EQUIP_KEYWORDS = ['物品强度','每秒伤害','护甲值','先祖传奇','先祖','传奇','稀有','魔法物品',
  '连枷','长柄武器','双手镰刀','双手钉锤','双手斧','双手剑','剑刃戟','图腾','聚能器','弩','魔杖','长杖','镰刀','钉锤','匕首','戒指','胸甲','头盔','护符','靴子','裤子','手套','双手锤'];

function detectCategory(text) {
  for (const cat of CATEGORY_PATTERNS) {
    if (cat.patterns.some(p => text.includes(p))) return cat.key;
  }
  if (EQUIP_KEYWORDS.some(kw => text.includes(kw))) return 'equipment';
  return 'other';
}

// ---- Attribute matching (regex engine, modeled after qiandao.com) ----
const OCR_SCOPE = 2; // ±N lines for prefix context search

// Weapon base stats that appear in the item stat block (not affixes)
const WEAPON_BASE_STATS = ['每秒伤害', '每次命中伤害', '每秒攻击次数'];

function isNonAffixLine(line) {
  if (WEAPON_BASE_STATS.some(s => line.includes(s))) return true;
  // Base armor (plain number, no +/×/x prefix) — same for all copies of an item
  if (line.includes('护甲值') && !/^[+×x\[]/.test(line.trim())) return true;
  // Unclosed bracket like "[75" — part of a cross-line unique power description
  if (/\[[+\d.\-,]*$/.test(line) && !line.includes(']')) return true;
  // Flavor text / lore: mid-text Chinese punctuation (not stray leading bullet)
  // Only if no value patterns present — affixes can have commas (e.g. 幸运一击：减速)
  const body = line.replace(/^[。，、\s]+/, '');
  const hasValues = /[+\d.]/.test(body);
  if (!hasValues && body.length > 15 && /[，。！？、]/.test(body)) return true;
  // Set bonus bullet lines (·xxx) and set progress indicators like 狂战士炼狱(2/5)
  if (/^·/.test(line.trim())) return true;
  if (/\(\d+\/\d+\)/.test(line)) return true;
  // Set section headers like (2)套装： (after set progress line)
  if (/^\(\d+\)\s*套装/.test(line.trim())) return true;
  return false;
}

function stripValues(line) {
  return line
    .replace(/\[[+\d.\-,]+\s*[-~]\s*[+\d.\-,]+\]%?|\[[+\d.\-,]+\]%?|\[[xX]\]|[+×]\d+[.,]?\d*\s*%|[+×]\d+[.,]?\d*|\d+[.,]?\d*\s*%|\d+[.,]?\d*/g, '')
    .replace(/\s+/g, '');
}

function buildKeywordRegex(attrName) {
  const cleaned = stripValues(attrName).replace(/[xX]/g, '');
  if (cleaned.length < 2) return null;
  const escaped = cleaned.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped);
}

function extractRange(rawLine) {
  const m = rawLine.match(/(\[[+\d.\-,]+\s*[-~]\s*[+\d.\-,]+\]%?\[[xX]\]|\[[+\d.\-,]+\s*[-~]\s*[+\d.\-,]+\]%?|\[[+\d.\-,]+\]%?\[[xX]\]|\[[+\d.\-,]+\]%?|[+×]\d+[.,]?\d*\s*%\[[xX]\]|[+×]\d+[.,]?\d*\s*%|[+×]\d+[.,]?\d*\[[xX]\]|[+×]\d+[.,]?\d*|\d+[.,]?\d*\s*%\[[xX]\]|\d+[.,]?\d*\s*%)/);
  return m ? m[1].trim() : '';
}

// Extract unique power value+range for 暗金神符 3rd attribute
// Looks for pattern: value%[x][range]% or value%[range]%
const UNIQUE_POWER_RE = /(\d+[.,]?\d*%)(\[[xX]\])?(\[\d+[.,]?\d*\s*-\s*\d+[.,]?\d*\]%)/;

function extractUniquePower(text) {
  const rawLines = text.split('\n').filter(l => l.trim());
  // 1. Search single lines for complete pattern (value%[x][range]% or value%[range]%)
  for (const line of rawLines) {
    const m = line.match(UNIQUE_POWER_RE);
    if (m) return m[1] + (m[2] || '') + m[3];
  }
  // 2. Search adjacent line pairs
  for (let j = rawLines.length - 1; j >= 1; j--) {
    const pairText = rawLines[j - 1] + rawLines[j];
    const m = pairText.match(UNIQUE_POWER_RE);
    if (m) return m[1] + (m[2] || '') + m[3];
  }
  return '';
}

const VAL_LEADING_RE = /^(\[?[+×]?\d[\d,.]*(?:\s*[-~]\s*[+×]?\d[\d,.]*)?\]?\s*%?)/;

function simplifyValueOnly(attr) {
  const clean = attr.replace(/^[。，、·\s]+/, '');
  const m = clean.match(VAL_LEADING_RE);
  if (!m) {
    // No leading value — return trailing range only (e.g. unique power text)
    const trailRange = extractRange(clean);
    return trailRange || clean;
  }
  const leadingVal = m[1].trim();
  const rest = clean.slice(m[0].length).trim();
  const trailRange = extractRange(rest);
  if (trailRange && rest.endsWith(trailRange)) return leadingVal + ' ' + trailRange;
  const bracketRange = rest.match(/^(\[[^\]]+\])/);
  if (bracketRange) return leadingVal + bracketRange[1];
  return leadingVal;
}

function formatDisplay(rawText, attr, mainPart) {
  if (attr.includes(':') || attr.includes('：')) return rawText;
  const clean = rawText.replace(/^[。，、\s]+/, '');
  const range = extractRange(clean);
  if (!range || clean.indexOf(range) !== 0) return rawText;
  const rest = clean.slice(range.length);
  if (!rest) return rawText;
  const trailRange = extractRange(rest);
  if (trailRange && rest.endsWith(trailRange)) {
    return range + trailRange + ' ' + mainPart;
  }
  return range + ' ' + mainPart;
}

function extractNumeric(rawLine) {
  const cleaned = rawLine.replace(/[,，]/g, '').replace(/[+]/g, '');
  const pctMatch = cleaned.match(/(\d+[.]?\d*)\s*%/);
  if (pctMatch) return parseFloat(pctMatch[1]);
  const nums = cleaned.match(/\d+[.]?\d*/g);
  if (!nums) return 0;
  const values = nums.map(Number).filter(n => n > 0);
  return values.length > 0 ? Math.max(...values) : 0;
}


function matchAttributes(text, category) {
  const rawLines = text.split('\n').filter(l => l.trim());
  const rawResults = [];
  const seenCore = new Set();
  const claimedLines = new Set();

  // Singles first (prefer exact line match), then pairs (cross-line attrs)
  const candidates = [];
  for (let i = 0; i < rawLines.length; i++) {
    candidates.push({ text: rawLines[i], stripped: stripValues(rawLines[i]), lineIdx: i, isPair: false });
  }
  for (let i = 0; i < rawLines.length - 1; i++) {
    const pairText = rawLines[i] + rawLines[i + 1];
    candidates.push({ text: pairText, stripped: stripValues(pairText), lineIdx: i, isPair: true });
  }

  const slot = category === 'equipment' ? (extractType(text) || 'default') : category;
  const catConfig = ATTR_CONFIG[category] || {};
  const slotConfig = catConfig[slot] || catConfig['default'] || {};

  for (const pa of PARSED_ATTRS) {
    if (seenCore.has(pa.baseAttr)) continue;

    let matchedCandidate = null;

    for (const cand of candidates) {
      const involvedLines = cand.isPair ? [cand.lineIdx, cand.lineIdx + 1] : [cand.lineIdx];
      if (involvedLines.some(l => claimedLines.has(l))) continue;

      const kwMatch = pa.keywordRegex.test(cand.stripped);
      if (!kwMatch) {
        if (!pa.fullRegex || !pa.fullRegex.test(cand.stripped)) continue;
      }

      if (pa.prefixRegex) {
        let prefixFound = false;
        const start = Math.max(0, cand.lineIdx - OCR_SCOPE);
        const end = Math.min(rawLines.length, cand.lineIdx + OCR_SCOPE + (cand.isPair ? 3 : 2));
        for (let j = start; j < end; j++) {
          if (pa.prefixRegex.test(stripValues(rawLines[j]))) { prefixFound = true; break; }
        }
        if (!prefixFound && !pa.prefixRegex.test(stripValues(text))) continue;
      }

      if (isNonAffixLine(cand.text)) continue;

      // Don't pair-steal: if first line is already a complete value-line affix
      // and the keyword only exists in the second line, skip this pair
      if (cand.isPair) {
        const firstStripped = stripValues(rawLines[cand.lineIdx]);
        const firstLooksAffix = /^[+×x\[]/.test(rawLines[cand.lineIdx].trim());
        if (firstLooksAffix && !pa.keywordRegex.test(firstStripped)) continue;
      }

      matchedCandidate = cand;
      break;
    }

    if (!matchedCandidate) continue;

    if (matchedCandidate.isPair) {
      claimedLines.add(matchedCandidate.lineIdx);
      claimedLines.add(matchedCandidate.lineIdx + 1);
    } else {
      claimedLines.add(matchedCandidate.lineIdx);
    }

    let displayText = formatDisplay(matchedCandidate.text, pa.raw, pa.mainPart);

    if (!pa.isStarred) {
      const extractedVal = extractNumeric(matchedCandidate.text);
      const threshold = slotConfig[pa.raw] || slotConfig[pa.mainPart] || 0;
      if (extractedVal > 0 && threshold > 0 && extractedVal >= threshold) {
        displayText = '*' + displayText;
      }
    } else if (!displayText.startsWith('*')) {
      displayText = '*' + displayText;
    }

    seenCore.add(pa.baseAttr);
    rawResults.push({ text: displayText, raw: matchedCandidate.text, lineIdx: matchedCandidate.lineIdx });
  }

  rawResults.sort((a, b) => a.lineIdx - b.lineIdx);
  return rawResults;
}

// ---- Rune set matching ----
function matchRuneSet(text) {
  for (const rs of RUNE_SETS) {
    if (text.includes(rs)) return rs;
  }
  // Try partial match (the part before 之)
  for (const rs of RUNE_SETS) {
    const parts = rs.split('之');
    if (parts.length >= 2 && text.includes(parts[0])) return rs;
  }
  return '';
}

// ---- Name extraction ----
function extractName(text) {
  const lines = text.split('\n').filter(Boolean);
  let name = '';
  for (const line of lines) {
    const clean = line.replace(/^[\d\s◆⑧}]+/, '').trim();
    if (clean.length >= 3 && !clean.match(/^[+\-]\d/) && !clean.match(/^\d+%/)) {
      name = clean;
      break;
    }
  }
  if (!name) name = lines[0]?.trim() || '未知';
  return name.replace(/^[◆⑧}]+/, '').trim();
}

// ---- Quality detection ----
function detectQuality(text) {
  if (text.includes('暗金')) return '暗金';
  if (text.includes('传奇')) return '传奇';
  if (text.includes('稀有')) return '稀有';
  if (text.includes('魔法')) return '魔法';
  return '';
}

// ---- Type extraction (装备) ----
const EQUIP_TYPES = ['连枷','长柄武器','双手镰刀','双手钉锤','双手锤','双手斧','双手剑','剑刃戟','图腾','聚能器','弩','魔杖','长杖','镰刀','钉锤','匕首','盾','弓','斧','杖','传奇剑','戒指','胸甲','头盔','护符','靴子','裤子','手套'];

function extractType(text) {
  for (const t of EQUIP_TYPES) {
    if (text.includes(t)) return t;
  }
  return '';
}

// ---- Slots (封印) ----
function extractSealSlots(text) {
  return text.includes('+1神符插槽') || text.includes('+1 神符插槽') ? '6孔' : '5孔';
}

function extractSealSetBonus(text) {
  const lines = text.split('\n').filter(l => l.trim());
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    // "套装：xxx" or "套装属性 xxx"
    const m = line.match(/^套装[：:属性]*\s*(.+)/);
    if (m && m[1].length > 2) return m[1].trim();
    if (line.startsWith('套装') && i + 1 < lines.length) {
      const next = lines[i + 1].trim();
      if (next.length > 2 && !next.includes('神符插槽')) return next;
    }
    // "布尔凯索骄傲：" style set bonus — a name ending with ：followed by effect text
    if (/[：:]$/.test(line) && !/^(需要|出售|物品|解锁|装备)/.test(line) && line.length >= 3) {
      if (i + 1 < lines.length) {
        let bonus = line + lines[i + 1].trim();
        // Handle text split across 3 lines (e.g. "缩\n减")
        if (i + 2 < lines.length) {
          const next2 = lines[i + 2].trim();
          if (next2.length <= 3 && !/^(需要|出售|物品|解锁|[+\d])/.test(next2)) {
            bonus += next2;
          }
        }
        if (bonus.length > line.length + 2 && !bonus.includes('神符插槽')) return bonus;
      }
    }
  }
  return '';
}

// ---- Attributes list endpoint ----
export function getAttributes(req, res) {
  reloadData();
  res.json({ attributes: ATTRS, runeSets: RUNE_SETS });
}

function saveAttrConfig() {
  fs.writeFileSync(
    path.join(DATA_DIR, 'attributeConfig.json'),
    JSON.stringify(ATTR_CONFIG, null, 2)
  );
}

// Full attribute config with thresholds
export function getAttributeConfig(req, res) {
  reloadData();
  const result = {};
  for (const cat of ['equipment','rune','seal','other']) {
    result[cat] = (ATTR_CONFIG[cat] && typeof ATTR_CONFIG[cat] === 'object') ? ATTR_CONFIG[cat] : {};
  }
  res.json({ config: result, attributes: ATTRS });
}

export function updateAttributeConfig(req, res) {
  const { category, slot, thresholds } = req.body;
  if (!category || !slot || !thresholds || typeof thresholds !== 'object') {
    return res.status(400).json({ message: '请提供 category, slot 和 thresholds' });
  }
  if (!ATTR_CONFIG[category]) ATTR_CONFIG[category] = {};
  if (!ATTR_CONFIG[category][slot]) ATTR_CONFIG[category][slot] = {};
  Object.assign(ATTR_CONFIG[category][slot], thresholds);
  for (const k of Object.keys(ATTR_CONFIG[category][slot])) {
    if (!ATTR_CONFIG[category][slot][k]) delete ATTR_CONFIG[category][slot][k];
  }
  if (Object.keys(ATTR_CONFIG[category][slot]).length === 0) {
    delete ATTR_CONFIG[category][slot];
  }
  saveAttrConfig();
  res.json({ message: '已保存' });
}

export function deleteAttributeConfig(req, res) {
  const { category, slot, attr } = req.params;
  if (ATTR_CONFIG[category]?.[slot]?.[attr] !== undefined) {
    delete ATTR_CONFIG[category][slot][attr];
    if (Object.keys(ATTR_CONFIG[category][slot]).length === 0) {
      delete ATTR_CONFIG[category][slot];
    }
    saveAttrConfig();
    return res.json({ message: '已删除' });
  }
  res.status(404).json({ message: '配置不存在' });
}

export function addAttribute(req, res) {
  const { name } = req.body;
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ message: '属性名至少2个字符' });
  }
  const trimmed = name.trim();
  if (ATTRS.includes(trimmed)) {
    return res.status(400).json({ message: '该属性已存在' });
  }
  ATTRS.push(trimmed);
  ATTRS.sort();
  fs.writeFileSync(
    path.join(DATA_DIR, 'attributes.json'),
    JSON.stringify(ATTRS, null, 2)
  );
  res.json({ message: '已添加', name: trimmed });
}

export function deleteAttribute(req, res) {
  const { name } = req.params;
  const idx = ATTRS.indexOf(name);
  if (idx < 0) return res.status(404).json({ message: '属性不存在' });
  ATTRS.splice(idx, 1);
  fs.writeFileSync(
    path.join(DATA_DIR, 'attributes.json'),
    JSON.stringify(ATTRS, null, 2)
  );
  // Also remove from config
  if (ATTR_CONFIG[name]) { delete ATTR_CONFIG[name]; saveAttrConfig(); }
  res.json({ message: '已删除', name });
}

// ---- Baidu OCR ----
async function baiduOcrImage(imagePath, retries = 3) {
  const token = await getBaiduToken();
  const mode = db.prepare("SELECT value FROM settings WHERE key = 'ocr_mode'").get()?.value || 'general_basic';
  const fullPath = path.join(UPLOADS_DIR, path.basename(imagePath));
  const imageBase64 = fs.readFileSync(fullPath).toString('base64');

  for (let attempt = 0; attempt < retries; attempt++) {
    const resp = await fetch(`https://aip.baidubce.com/rest/2.0/ocr/v1/${mode}?access_token=${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `image=${encodeURIComponent(imageBase64)}`,
    });
    const data = await resp.json();
    if (!data.error_code) {
      return (data.words_result || []).map(w => w.words).join('\n');
    }
    // QPS limit — wait and retry
    if (data.error_code === 18 && attempt < retries - 1) {
      await new Promise(r => setTimeout(r, 1500));
      continue;
    }
    throw new Error(`Baidu OCR error ${data.error_code}: ${data.error_msg}`);
  }
}

// ---- Main handler ----
export async function recognize(req, res) {
  const { images } = req.body;
  if (!images || !Array.isArray(images) || images.length === 0) {
    return res.status(400).json({ message: '请提供图片路径数组' });
  }

  const provider = db.prepare("SELECT value FROM settings WHERE key = 'ocr_provider'").get()?.value || 'mock';

  if (provider === 'mock') {
    return res.json({ results: images.map(img => ({ image: img, category: 'equipment', text: '', name: '', properties: {} })) });
  }

  if (provider === 'baidu') {
    try {
      reloadData();
      const results = [];
      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        if (i > 0) await new Promise(r => setTimeout(r, 600)); // avoid Baidu QPS limit
        const text = await baiduOcrImage(img);
        const category = detectCategory(text);
        const name = extractName(text);
        const matchedAttrObjs = matchAttributes(text, category);
        const matchedAttrs = matchedAttrObjs.map(r => r.text);
        const result = { image: img, category, text, name, properties: { matchedAttrs } };

        if (category === 'rune') {
          result.properties.matchedAttrs = matchedAttrObjs.slice(0, 2).map(r => r.text);
          result.properties.quality = detectQuality(text);
          if (!text.includes('暗金')) {
            result.properties.runeSet = matchRuneSet(text);
          }
        }

        if (category === 'equipment') {
          result.properties.equipType = extractType(text);
          result.properties.matchedAttrs = matchedAttrObjs.slice(0, 4).map(r => r.text);
          result.properties.quality = detectQuality(text);
        }
        if (category === 'seal') {
          result.properties.matchedAttrs = matchedAttrObjs.slice(0, 1).map(r => r.text);
          result.properties.sealSlots = extractSealSlots(text);
          result.properties.hasRuneSocket = text.includes('+1神符插槽') || text.includes('+1 神符插槽') ? '有' : '无';
          result.properties.setBonus = extractSealSetBonus(text);
        }

        results.push(result);
      }
      return res.json({ results });
    } catch (e) {
      console.error('[ocr] baidu error:', e.message);
      return res.status(502).json({ message: `百度OCR识别失败: ${e.message}` });
    }
  }

  return res.status(400).json({ message: `未知OCR提供商: ${provider}` });
}
