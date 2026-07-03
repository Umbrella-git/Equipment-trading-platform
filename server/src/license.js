import os from 'os';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DATA_DIR } from './utils/paths.js';

const LICENSE_FILE = path.join(DATA_DIR, 'license.dat');
const ACTIVATION_SERVER = (process.env.ACTIVATION_SERVER || 'http://8.154.17.120:3099').trim().replace(/\/+$/, '');
const REVALIDATE_DAYS = 7;

export function getMachineId() {
  const ifaces = os.networkInterfaces();
  const macs = [];
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name]) {
      if (iface.mac && iface.mac !== '00:00:00:00:00:00') {
        macs.push(iface.mac);
      }
    }
  }
  const fingerprint = `${os.hostname()}-${macs.sort().join(',')}-${os.platform()}-${os.arch()}`;
  return crypto.createHash('sha256').update(fingerprint).digest('hex').slice(0, 16);
}

let _cachedLicense = null;
export function getCachedLicense() { return _cachedLicense; }

function isDev() {
  return process.env.BUNDLED !== '1';
}

export async function checkLicense() {
  if (isDev()) {
    _cachedLicense = { valid: true, dev: true, type: 'dev' };
    return _cachedLicense;
  }

  try {
    if (fs.existsSync(LICENSE_FILE)) {
      const data = JSON.parse(fs.readFileSync(LICENSE_FILE, 'utf8'));
      if (data.machineId !== getMachineId()) {
        _cachedLicense = { valid: false, reason: 'machine_mismatch', type: 'none' };
        return _cachedLicense;
      }
      if (data.expiresAt && Date.now() > new Date(data.expiresAt).getTime()) {
        _cachedLicense = { valid: false, reason: 'expired', type: 'expired' };
        return _cachedLicense;
      }
      const result = await validateWithServer(data.token);
      if (!result.valid) {
        _cachedLicense = { valid: false, reason: result.reason || 'server_rejected', type: result.reason === 'deactivated' ? 'revoked' : 'revoked' };
        return _cachedLicense;
      }
      data.lastCheck = Date.now();
      fs.writeFileSync(LICENSE_FILE, JSON.stringify(data));
      _cachedLicense = { valid: true, type: 'activated', expiresAt: data.expiresAt, machineId: data.machineId };
      return _cachedLicense;
    }

    _cachedLicense = { valid: false, reason: 'no_license', type: 'none' };
    return _cachedLicense;
  } catch (e) {
    console.error('License check error:', e.message);
    _cachedLicense = { valid: false, reason: 'error', type: 'error' };
    return _cachedLicense;
  }
}

async function validateWithServer(token) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${ACTIVATION_SERVER}/api/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return { valid: offlineFallback() };
    return await res.json();
  } catch {
    return { valid: offlineFallback() };
  }
}

function offlineFallback() {
  try {
    if (!fs.existsSync(LICENSE_FILE)) return false;
    const data = JSON.parse(fs.readFileSync(LICENSE_FILE, 'utf8'));
    return (Date.now() - (data.lastCheck || 0)) < REVALIDATE_DAYS * 24 * 60 * 60 * 1000;
  } catch { return false; }
}

let _recheckTimer = null;

export function startPeriodicCheck(intervalHours = 24) {
  if (_recheckTimer) clearInterval(_recheckTimer);
  _recheckTimer = setInterval(async () => {
    if (isDev()) return;
    try {
      if (!fs.existsSync(LICENSE_FILE)) return;
      const data = JSON.parse(fs.readFileSync(LICENSE_FILE, 'utf8'));
      const result = await validateWithServer(data.token);
      if (!result.valid) {
        _cachedLicense = { valid: false, reason: result.reason || 'server_rejected', type: 'revoked' };
        console.log('License revoked by periodic check:', result.reason);
      } else {
        data.lastCheck = Date.now();
        fs.writeFileSync(LICENSE_FILE, JSON.stringify(data));
      }
    } catch (e) {
      // Network error — skip, don't false-positive
    }
  }, intervalHours * 60 * 60 * 1000);
  _recheckTimer.unref();
}

export async function activateLicense(licenseKey) {
  const machineId = getMachineId();
  const res = await fetch(`${ACTIVATION_SERVER}/api/activate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ licenseKey, machineId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || '激活失败');

  const dir = path.dirname(LICENSE_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(LICENSE_FILE, JSON.stringify({
    token: data.token,
    machineId,
    expiresAt: data.expiresAt || null,
    lastCheck: Date.now(),
  }));

  _cachedLicense = { valid: true, type: 'activated', expiresAt: data.expiresAt || null, machineId };
  return _cachedLicense;
}
