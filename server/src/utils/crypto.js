import crypto from 'crypto';

const SECRET = 'equipment-trading-secret-key-2024';
const ALGO = 'aes-256-gcm';
const KEY = crypto.scryptSync(SECRET, 'equipment-salt', 32);

export function encrypt(plaintext) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGO, KEY, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag();
  return `enc:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted}`;
}

export function decrypt(ciphertext) {
  if (!ciphertext || !ciphertext.startsWith('enc:')) return ciphertext;
  const parts = ciphertext.split(':');
  if (parts.length !== 4) return ciphertext;
  const [, ivHex, tagHex, data] = parts;
  const decipher = crypto.createDecipheriv(ALGO, KEY, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  let decrypted = decipher.update(data, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function mask(value) {
  if (!value) return '';
  const plain = value.startsWith('enc:') ? decrypt(value) : value;
  if (plain.length <= 4) return '****';
  return plain.slice(0, 4) + '****';
}

export const SENSITIVE_KEYS = ['ocr_api_key', 'ocr_secret_key'];
