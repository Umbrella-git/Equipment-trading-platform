import bcrypt from 'bcryptjs';
import db from './db.js';

const count = db.prepare('SELECT COUNT(*) as c FROM items').get().c;
if (count > 0) {
  console.log('Database already seeded, skipping.');
  process.exit(0);
}

// Users
const adminHash = bcrypt.hashSync('admin123', 10);
db.prepare('INSERT OR IGNORE INTO users (username, password, role, is_owner) VALUES (?,?,?,1)').run('admin', adminHash, 'admin');
const userHash = bcrypt.hashSync('user123', 10);
db.prepare('INSERT OR IGNORE INTO users (username, password, role) VALUES (?,?,?)').run('user', userHash, 'user');

// Seed items with different statuses
const items = [
  { name: '远古战锤', category: 'equipment', price: 150000000, stock: 1, status: 'approved', source: '供应商A', properties: { slot:'武器',itemPower:910,requiredLevel:80,dps:2350,classReq:'野蛮人',affix1:'力量 +220',affix2:'暴击伤害 +52%',affix3:'核心技能伤害 +35%',affix4:'易伤伤害 +28%',tempering1:'压制伤害 +40%',aspectName:'先祖之力',aspectEffect:'先祖之锤伤害提高60%',sockets:'2孔 (皇家钻石)',quality:'传奇' } },
  { name: '风暴冠冕', category: 'equipment', price: 80000000, stock: 1, status: 'pending', source: '供应商B', properties: { slot:'头盔',itemPower:885,requiredLevel:75,armor:1150,classReq:'德鲁伊',affix1:'最大生命 +1500',affix2:'冷却缩减 +9%',affix3:'全元素抗性 +18%',tempering1:'风暴技能伤害 +25%',aspectName:'风暴之眼',aspectEffect:'风暴技能暴击后生成闪电',sockets:'1孔 (无瑕钻石)',quality:'传奇' } },
  { name: '龙骨战甲', category: 'equipment', price: 120000000, stock: 1, status: 'listed', source: '供应商A', properties: { slot:'胸甲',itemPower:900,requiredLevel:78,armor:1850,classReq:'不限',affix1:'全属性 +90',affix2:'物理伤害减免 +12%',affix3:'最大生命 +1800',tempering1:'护甲 +10%',aspectName:'不灭之躯',aspectEffect:'生命低于30%时获得无敌',quality:'传奇' } },
  { name: '安达利尔的面容', category: 'equipment', price: 500000000, stock: 1, status: 'approved', source: '供应商C', properties: { slot:'头盔',itemPower:925,requiredLevel:80,armor:1280,classReq:'不限',affix1:'全属性 +100',affix2:'攻击速度 +18%',affix3:'毒素抗性 +45%',affix4:'生命窃取 +3%',uniquePowerName:'毒气新星',uniquePowerEffect:'攻击有25%几率触发毒气新星，造成6000点毒素伤害',isMythic:'是',sockets:'2孔' } },
  { name: '末日使者', category: 'equipment', price: 800000000, stock: 1, status: 'approved', source: '供应商C', properties: { slot:'武器',itemPower:925,requiredLevel:80,dps:2850,classReq:'野蛮人',affix1:'力量 +280',affix2:'暴击伤害 +65%',affix3:'核心技能伤害 +45%',affix4:'对精英伤害 +30%',uniquePowerName:'末日降临',uniquePowerEffect:'击杀敌人时触发毁灭新星',isMythic:'是',sockets:'2孔' } },
  { name: '乌尔', category: 'rune', price: 50000000, stock: 5, status: 'approved', source: '供应商A', properties: { runeType:'仪式符文',runeEffect:'每消耗25点怒气获得1层充能',rarity:'传奇',offeringCost:150,acquisition:'击败世界首领掉落' } },
  { name: '坦', category: 'rune', price: 35000000, stock: 3, status: 'pending', source: '供应商B', properties: { runeType:'召唤符文',runeEffect:'充能达到8层时召唤狼灵协助战斗',rarity:'传奇',offeringCost:800,acquisition:'梦魇地下城奖励' } },
  { name: '疾风之力', category: 'seal', price: 20000000, stock: 2, status: 'approved', source: '供应商A', properties: { aspectCategory:'攻击',imprintSlots:'武器、手套、戒指',aspectEffect:'核心技能伤害提高25%',isMaxRoll:'是',valueRange:'[15-25]%' } },
  { name: '不朽之魂', category: 'seal', price: 30000000, stock: 1, status: 'listed', source: '供应商C', properties: { aspectCategory:'防御',imprintSlots:'头盔、胸甲、裤子',aspectEffect:'生命低于50%时获得35%伤害减免',isMaxRoll:'否',valueRange:'[20-40]%' } },
  { name: '无瑕钻石', category: 'other', price: 1500000, stock: 50, status: 'approved', source: '供应商A', properties: { itemType:'宝石',stackCount:50,itemDesc:'可镶嵌于武器，提高暴击伤害' } },
  { name: '天使之息', category: 'other', price: 2000000, stock: 30, status: 'pending', source: '供应商B', properties: { itemType:'药水',stackCount:30,itemDesc:'可制作高级治疗药水' } },
];

const stmt = db.prepare('INSERT INTO items (name, category, price, stock, status, source, properties) VALUES (?,?,?,?,?,?,?)');
for (const item of items) {
  stmt.run(item.name, item.category, item.price, item.stock, item.status, item.source, JSON.stringify(item.properties));
}

console.log('Seed data created!');
console.log('  admin / admin123');
console.log('  user  / user123');
console.log(`  ${items.length} items (pending/approved/listed)`);
