import sharp from 'sharp';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, '..', '..', 'uploads');

export function generateCode(id) {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(id).padStart(4, '0');
  return `D4-${yy}${mm}${dd}-${seq}`;
}

export async function embedCodeInImage(imagePath, code) {
  const fullPath = path.join(uploadDir, path.basename(imagePath));
  // subtle watermark: small white text with shadow, bottom-right corner
  const svgOverlay = `<svg width="280" height="40">
    <defs>
      <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="1" dy="1" stdDeviation="1.5" flood-color="rgba(0,0,0,0.5)"/>
      </filter>
    </defs>
    <text x="100%" y="75%" text-anchor="end" fill="rgba(255,255,255,0.45)" font-size="16" font-family="monospace" filter="url(#shadow)">${code}</text>
  </svg>`;

  const outPath = fullPath.replace(/(\.\w+)$/, '_coded$1');
  await sharp(fullPath)
    .composite([{ input: Buffer.from(svgOverlay), gravity: 'southeast' }])
    .toFile(outPath);
  return outPath;
}
