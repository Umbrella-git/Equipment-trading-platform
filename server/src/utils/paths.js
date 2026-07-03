import path from 'path';
import { fileURLToPath } from 'url';

const isBundled = process.env.BUNDLED === '1';

export const ROOT = isBundled ? process.cwd() : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const DB_PATH = path.join(ROOT, 'data.db');
export const UPLOADS_DIR = path.join(ROOT, 'uploads');
export const CLIENT_DIST = path.join(ROOT, 'client', 'dist');
export const DATA_DIR = path.join(ROOT, 'data');
