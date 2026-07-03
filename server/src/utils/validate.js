// Input validation & sanitization

// Strip HTML/script tags, control chars, keep CJK + common symbols
export function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/<[^>]*>/g, '')           // strip HTML tags
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // strip control chars
    .replace(/\\/g, '\\\\')            // escape backslashes
    .trim()
    .slice(0, 500);                    // max length
}

// Username: 2-30 chars, alphanumeric + Chinese + underscore
export function isValidUsername(u) {
  if (typeof u !== 'string') return false;
  return /^[\w一-鿿]{2,30}$/.test(u) && !/^\d+$/.test(u);
}

// Password: 6-128 chars, no spaces, no control chars
export function isValidPassword(p) {
  if (typeof p !== 'string') return false;
  return p.length >= 6 && p.length <= 128 && !/[\s\x00-\x1F\x7F]/.test(p);
}

// Phone: China mobile 11 digits starting with 1
export function isValidPhone(p) {
  if (typeof p !== 'string') return false;
  return /^1[3-9]\d{9}$/.test(p);
}

// Generic safe string check — no HTML/script injection patterns
export function isSafeString(str) {
  if (typeof str !== 'string') return false;
  return !/<script|<\/script|<iframe|onerror\s*=|onload\s*=|javascript\s*:/i.test(str);
}

// Validate and sanitize an object's string fields
export function validateBody(body, fields) {
  const errors = [];
  const cleaned = {};
  for (const [key, rule] of Object.entries(fields)) {
    const val = body[key];
    if (rule.required && (!val || (typeof val === 'string' && !val.trim()))) {
      errors.push(`${rule.label || key}不能为空`);
      continue;
    }
    if (val === undefined || val === null || val === '') {
      cleaned[key] = val;
      continue;
    }
    const s = sanitize(String(val));
    if (!isSafeString(s)) {
      errors.push(`${rule.label || key}包含非法字符`);
      continue;
    }
    if (rule.validate && !rule.validate(s)) {
      errors.push(rule.message || `${rule.label || key}格式不正确`);
      continue;
    }
    cleaned[key] = s;
  }
  return { errors, cleaned };
}
