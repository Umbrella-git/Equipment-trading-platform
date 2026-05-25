// OCR Recognition — Diablo 4 Item Screenshots
// Reads provider config from settings table (configured via /api/settings)

import db from '../db.js';

const MOCK_ITEMS = {
  equipment: {
    names: ['远古之锤', '裂地者', '风暴头盔', '龙骨胸甲', '暗影手套', '疾风护腿', '钢铁战靴', '屠龙大剑', '毁灭者', '精灵之弓'],
    slots: ['武器','头盔','胸甲','手套','裤子','靴子','副手','戒指','护身符'],
    classes: ['不限','野蛮人','法师','游侠','德鲁伊','死灵法师'],
    qualities: ['稀有','传奇','传奇','传奇'],
    affixes: [
      '力量 +180', '敏捷 +120', '智力 +150', '暴击几率 +7.5%', '暴击伤害 +45%',
      '核心技能伤害 +30%', '易伤伤害 +25%', '压制伤害 +50%',
      '全属性 +80', '最大生命 +1200', '护甲 +8.5%', '全元素抗性 +15%',
      '幸运一击几率 +5%', '冷却缩减 +8%', '资源生成 +10%', '移动速度 +12%',
    ],
  },
  unique: {
    names: ['安达利尔的面容', '哈洛加斯的愤怒', '末日使者', '祖父', '暴风之眼', '霜焰', '潘戈拉特的护手', '塞利格的融解之心'],
    slots: ['头盔','胸甲','手套','武器','戒指'],
    classes: ['不限','野蛮人','法师','游侠'],
    uniquePowers: [
      { name: '死亡之息', effect: '攻击有25%几率触发毒气新星，对周围敌人造成4500点毒素伤害' },
      { name: '狂暴之血', effect: '暴击时有40%几率触发血怒，提高30%伤害持续6秒' },
      { name: '末日降临', effect: '技能命中时对敌人施加暗影诅咒，使其受到的所有伤害提高50%' },
      { name: '远古之力', effect: '你的核心技能伤害提高80%，但消耗提高50%' },
    ],
  },
  rune: {
    names: ['乌尔', '坦', '拉斯', '伊格尼', '克伊', '艾姆', '特尔', '沙尔', '多勒', '伽尔'],
    types: ['仪式符文','召唤符文'],
    rarities: ['魔法','稀有','传奇'],
    effects: [
      '每消耗25点资源，获得1层充能', '充能达到5层时释放闪电新星',
      '使用核心技能时获得伤害减免15%', '移动20米生成一头狼灵',
      '站立不动2秒获得屏障', '击杀精英敌人释放陨石',
    ],
  },
  aspect: {
    names: ['疾风之力', '熔火之盾', '暗影之握', '不朽之魂', '元素共鸣', '狂暴突进', '冰霜护甲', '雷霆之怒'],
    categories: ['攻击','防御','通用','资源','机动'],
    slots: ['武器','手套','戒指','护身符','头盔','胸甲','靴子'],
    effects: [
      '核心技能伤害提高 [15-35]%',
      '受到伤害时获得 [8-20]% 伤害减免',
      '控制敌人时暴击几率提高 [10-25]%',
      '击杀敌人后回复 [5-15]% 最大生命',
      '施放终极技能时重置所有冷却时间',
    ],
  },
  other: {
    names: ['无瑕钻石', '皇家绿宝石', '完美骷髅', '遗忘之魂', '恶魔玫瑰', '天使之息', '低语钥匙', '流浪者古币'],
    types: ['宝石','骷髅','材料','药水','钥匙','消耗品'],
  },
};

function randomPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function generateEquipmentProps() {
  const m = MOCK_ITEMS.equipment;
  const slot = randomPick(m.slots);
  const isWeapon = ['武器','副手','盾牌'].includes(slot);
  return {
    slot,
    itemPower: 700 + Math.floor(Math.random() * 225),
    requiredLevel: 50 + Math.floor(Math.random() * 50),
    dps: isWeapon ? 800 + Math.floor(Math.random() * 1200) : 0,
    armor: !isWeapon ? 600 + Math.floor(Math.random() * 900) : 0,
    classReq: randomPick(m.classes),
    affix1: randomPick(m.affixes),
    affix2: randomPick(m.affixes),
    affix3: Math.random() > 0.3 ? randomPick(m.affixes) : '',
    affix4: Math.random() > 0.5 ? randomPick(m.affixes) : '',
    tempering1: Math.random() > 0.4 ? randomPick(m.affixes) : '',
    tempering2: Math.random() > 0.7 ? randomPick(m.affixes) : '',
    aspectName: '传奇威能',
    aspectEffect: Math.random() > 0.3 ? randomPick(m.affixes) : '',
    sockets: Math.random() > 0.5 ? `${Math.floor(Math.random() * 2) + 1}孔 (${randomPick(['皇家钻石','无瑕绿宝石','完美骷髅'])})` : '',
    quality: randomPick(m.qualities),
  };
}

function generateUniqueProps() {
  const m = MOCK_ITEMS.unique;
  const slot = randomPick(m.slots);
  const power = randomPick(m.uniquePowers);
  return {
    slot,
    itemPower: 800 + Math.floor(Math.random() * 125),
    requiredLevel: 60 + Math.floor(Math.random() * 40),
    dps: slot === '武器' ? 900 + Math.floor(Math.random() * 1500) : 0,
    armor: slot !== '武器' ? 800 + Math.floor(Math.random() * 1000) : 0,
    classReq: randomPick(m.classes),
    affix1: randomPick(MOCK_ITEMS.equipment.affixes),
    affix2: randomPick(MOCK_ITEMS.equipment.affixes),
    affix3: randomPick(MOCK_ITEMS.equipment.affixes),
    affix4: randomPick(MOCK_ITEMS.equipment.affixes),
    uniquePowerName: power.name,
    uniquePowerEffect: power.effect,
    isMythic: Math.random() > 0.8 ? '是' : '否',
    sockets: Math.random() > 0.4 ? `${Math.floor(Math.random() * 2) + 1}孔` : '',
  };
}

function generateRuneProps() {
  const m = MOCK_ITEMS.rune;
  return {
    runeType: randomPick(m.types),
    runeEffect: randomPick(m.effects),
    rarity: randomPick(m.rarities),
    offeringCost: 10 + Math.floor(Math.random() * 190),
    acquisition: randomPick(['击败世界首领','完成梦魇地下城','低语古树奖励','炼狱狂潮掉落']),
  };
}

function generateAspectProps() {
  const m = MOCK_ITEMS.aspect;
  const slots = [];
  for (const s of m.slots) { if (Math.random() > 0.5) slots.push(s); }
  return {
    aspectCategory: randomPick(m.categories),
    imprintSlots: slots.join('、'),
    aspectEffect: randomPick(m.effects),
    isMaxRoll: Math.random() > 0.7 ? '是' : '否',
    valueRange: `[${Math.floor(Math.random() * 30) + 5}-${Math.floor(Math.random() * 20) + 35}]%`,
  };
}

function generateOtherProps() {
  const m = MOCK_ITEMS.other;
  return {
    itemType: randomPick(m.types),
    stackCount: Math.floor(Math.random() * 100) + 1,
    itemDesc: '用于制作和升级装备的重要材料',
  };
}

const GENERATORS = {
  equipment: { names: MOCK_ITEMS.equipment.names, gen: generateEquipmentProps },
  unique: { names: MOCK_ITEMS.unique.names, gen: generateUniqueProps },
  rune: { names: MOCK_ITEMS.rune.names, gen: generateRuneProps },
  aspect: { names: MOCK_ITEMS.aspect.names, gen: generateAspectProps },
  other: { names: MOCK_ITEMS.other.names, gen: generateOtherProps },
};

export function recognize(req, res) {
  const { images } = req.body;
  if (!images || !Array.isArray(images) || images.length === 0) {
    return res.status(400).json({ message: '请提供图片路径数组' });
  }

  const provider = db.prepare("SELECT value FROM settings WHERE key = 'ocr_provider'").get()?.value || 'mock';

  if (provider === 'mock') {
    const results = images.map(img => {
      const categories = Object.keys(GENERATORS);
      const cat = randomPick(categories);
      const gen = GENERATORS[cat];
      const props = gen.gen();
      return {
        image: img,
        category: cat,
        text: `${randomPick(gen.names)}\n${JSON.stringify(props, null, 2)}`,
        name: randomPick(gen.names),
        properties: props,
      };
    });
    return res.json({ results });
  }

  if (provider === 'baidu') {
    return res.status(501).json({ message: '百度OCR接口待接入' });
  }
  if (provider === 'tesseract') {
    return res.status(501).json({ message: 'Tesseract接口待接入' });
  }
  res.status(400).json({ message: `未知OCR提供商: ${provider}` });
}
