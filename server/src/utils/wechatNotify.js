import db from '../db.js';

export async function notifyReject(items) {
  const webhookUrl = db.prepare("SELECT value FROM settings WHERE key = 'wechat_webhook'").get()?.value;
  if (!webhookUrl) { console.log('[wechat] webhook not configured'); return; }

  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  if (list.length === 0) return;

  const lines = list.map((it, i) =>
    `${i + 1}. ${it.name || '未知'}  |  编号：${it.code || '-'}  |  来源：${it.source || '-'}`
  );
  const content = `装备不入库通知（共 ${list.length} 条）\n${lines.join('\n')}\n状态已变更为「不入库」，请及时处理。`;

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        msgtype: 'text',
        text: { content },
      }),
    });
    const result = await res.json();
    console.log('[wechat] notify sent:', list.length, 'items errcode:', result.errcode);
  } catch (e) {
    console.error('[wechat] notify failed:', e.message);
  }
}
