import express from 'express';
import cors from 'cors';
import path from 'path';
import authRoutes from './routes/auth.js';
import itemsRoutes from './routes/items.js';
import userRoutes from './routes/users.js';
import ocrRoutes from './routes/ocr.js';
import uploadRoutes from './routes/upload.js';
import settingsRoutes from './routes/settings.js';
import inviteRoutes from './routes/invite.js';
import { checkLicense, activateLicense, getMachineId, getCachedLicense, startPeriodicCheck } from './license.js';
import { UPLOADS_DIR, CLIENT_DIST } from './utils/paths.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// License state – checked asynchronously after listen
let license = { valid: false, type: 'none' };

// License check middleware (skip for license endpoints)
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/license')) return next();
  if (!license.valid) {
    return res.status(403).json({ message: '请先激活软件', needActivate: true });
  }
  next();
});

// License activation endpoints (always accessible)
app.post('/api/license/activate', async (req, res) => {
  try {
    const result = await activateLicense(req.body.licenseKey);
    Object.assign(license, result, { valid: true });
    res.json(result);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

app.get('/api/license/status', (req, res) => {
  const cached = getCachedLicense();
  res.json({ ...cached, machineId: getMachineId() });
});

app.use('/api/auth', authRoutes);
app.use('/api/items', itemsRoutes);
app.use('/api/users', userRoutes);
app.use('/api/ocr', ocrRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/invite', inviteRoutes);

app.use(express.static(CLIENT_DIST));

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return;
  res.sendFile(path.join(CLIENT_DIST, 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: err.message || '服务器错误' });
});

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`Server running at http://0.0.0.0:${PORT}`);
  license = await checkLicense();
  if (license.valid) startPeriodicCheck(24);
});
