import db from '../db.js';

// Check if a user can upload N more images today.
// Returns { allowed: boolean, used: number, limit: number, message: string }
export function checkUploadLimit(user, count = 1) {
  const limit = user.daily_upload_limit || 0;
  if (limit <= 0) return { allowed: true, used: 0, limit: 0, message: '' };

  const today = new Date().toISOString().slice(0, 10);
  const code = user.code || user.username;

  const row = db.prepare(
    "SELECT COUNT(*) as cnt FROM items WHERE source = ? AND date(created_at) = ? AND deleted = 0"
  ).get(code, today);

  const used = row?.cnt || 0;
  const remaining = limit - used;

  if (remaining <= 0) {
    return { allowed: false, used, limit, message: `今日上传已达上限 (${used}/${limit})` };
  }
  if (count > remaining) {
    return { allowed: false, used, limit, message: `本次上传 ${count} 张将超出每日上限 (${used}/${limit}，剩余 ${remaining} 张)` };
  }
  return { allowed: true, used, limit, message: '' };
}

// Get remaining upload count for a user today
export function getRemainingUploads(user) {
  const limit = user.daily_upload_limit || 0;
  if (limit <= 0) return -1; // unlimited
  const today = new Date().toISOString().slice(0, 10);
  const code = user.code || user.username;
  const row = db.prepare(
    "SELECT COUNT(*) as cnt FROM items WHERE source = ? AND date(created_at) = ? AND deleted = 0"
  ).get(code, today);
  return Math.max(0, limit - (row?.cnt || 0));
}
