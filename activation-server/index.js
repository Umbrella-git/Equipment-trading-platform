import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3099;
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_EXPIRY = '24h';

app.use(express.json());

// Rate limit per IP (100 requests per minute)
const rateLimit = new Map();
app.use((req, res, next) => {
  const ip = req.ip;
  const now = Date.now();
  const window = 60000; // 1 minute
  const max = 100;
  const record = rateLimit.get(ip);
  if (record && now - record.start < window) {
    record.count++;
    if (record.count > max) {
      return res.status(429).json({ message: '请求过于频繁' });
    }
  } else {
    rateLimit.set(ip, { start: now, count: 1 });
  }
  next();
});
// Cleanup stale entries every 5 minutes
setInterval(() => {
  const cutoff = Date.now() - 60000;
  for (const [ip, r] of rateLimit) {
    if (r.start < cutoff) rateLimit.delete(ip);
  }
}, 300000).unref();

const db = new Database(path.join(__dirname, 'licenses.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS license_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE NOT NULL,
    max_activations INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT DEFAULT NULL,
    notes TEXT DEFAULT '',
    created_at DATETIME DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS activations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    license_key TEXT NOT NULL,
    machine_id TEXT NOT NULL,
    token TEXT NOT NULL,
    deactivated INTEGER NOT NULL DEFAULT 0,
    activated_at DATETIME DEFAULT (datetime('now','localtime')),
    last_check_at DATETIME DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT (datetime('now','localtime'))
  );
`);

// Migration: add deactivated column if upgrading from older schema
try { db.exec('ALTER TABLE activations ADD COLUMN deactivated INTEGER NOT NULL DEFAULT 0'); } catch (e) {}
// Migration: add notes column to activations
try { db.exec('ALTER TABLE activations ADD COLUMN notes TEXT DEFAULT \'\''); } catch (e) {}

// Seed default admin
const adminCount = db.prepare('SELECT COUNT(*) as c FROM admins').get().c;
if (adminCount === 0) {
  const hash = bcrypt.hashSync('zhudaxian3', 10);
  db.prepare('INSERT INTO admins (username, password) VALUES (?, ?)').run('zgg3323262', hash);
  console.log('Seeded admin: zgg3323262');
}

function generateKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const parts = [];
  for (let i = 0; i < 4; i++) {
    let part = '';
    for (let j = 0; j < 4; j++) {
      part += chars[crypto.randomInt(chars.length)];
    }
    parts.push(part);
  }
  return `D4EQ-${parts.join('-')}`;
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: '请先登录' });
  }
  try {
    const payload = jwt.verify(header.split(' ')[1], JWT_SECRET);
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ message: '登录已过期' });
  }
}

// Generate keys
app.post('/api/admin/generate-keys', requireAdmin, (req, res) => {
  const { count = 1, maxActivations = 1, notes = '', expiresAt = null } = req.body;
  const keys = [];
  const stmt = db.prepare('INSERT INTO license_keys (key, max_activations, expires_at, notes) VALUES (?, ?, ?, ?)');
  for (let i = 0; i < count; i++) {
    const key = generateKey();
    stmt.run(key, maxActivations, expiresAt || null, notes);
    keys.push(key);
  }
  res.json({ keys });
});

// List keys
app.get('/api/admin/keys', requireAdmin, (req, res) => {
  const keys = db.prepare(`
    SELECT k.*,
      (SELECT COUNT(*) FROM activations a WHERE a.license_key = k.key AND a.deactivated = 0) as activation_count,
      (SELECT MAX(a.last_check_at) FROM activations a WHERE a.license_key = k.key) as last_seen
    FROM license_keys k ORDER BY k.created_at DESC
  `).all();
  res.json({ keys });
});

// List activations
app.get('/api/admin/activations', requireAdmin, (req, res) => {
  const acts = db.prepare(`
    SELECT a.*, k.notes as key_notes FROM activations a
    JOIN license_keys k ON a.license_key = k.key
    ORDER BY a.activated_at DESC
  `).all();
  res.json({ activations: acts });
});

// Update activation notes
app.patch('/api/admin/activations/:id/notes', requireAdmin, (req, res) => {
  const { notes } = req.body;
  db.prepare('UPDATE activations SET notes = ? WHERE id = ?').run(notes || '', req.params.id);
  res.json({ ok: true });
});

// Delete key
app.delete('/api/admin/keys/:id', requireAdmin, (req, res) => {
  const key = db.prepare('SELECT * FROM license_keys WHERE id = ?').get(req.params.id);
  if (!key) return res.status(404).json({ message: '不存在' });
  db.prepare('DELETE FROM activations WHERE license_key = ?').run(key.key);
  db.prepare('DELETE FROM license_keys WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Update key
app.patch('/api/admin/keys/:id', requireAdmin, (req, res) => {
  const { maxActivations, expiresAt, notes } = req.body;
  db.prepare('UPDATE license_keys SET max_activations = ?, expires_at = ?, notes = ? WHERE id = ?')
    .run(maxActivations, expiresAt || null, notes, req.params.id);
  res.json({ ok: true });
});

// Revoke activation
app.post('/api/admin/activations/:id/revoke', requireAdmin, (req, res) => {
  const act = db.prepare('SELECT * FROM activations WHERE id = ?').get(req.params.id);
  if (!act) return res.status(404).json({ message: '不存在' });
  db.prepare('UPDATE activations SET deactivated = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Restore activation
app.post('/api/admin/activations/:id/restore', requireAdmin, (req, res) => {
  const act = db.prepare('SELECT * FROM activations WHERE id = ?').get(req.params.id);
  if (!act) return res.status(404).json({ message: '不存在' });
  db.prepare('UPDATE activations SET deactivated = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Activate
app.post('/api/activate', (req, res) => {
  const { licenseKey, machineId } = req.body;
  if (!licenseKey || !machineId) {
    return res.status(400).json({ message: '参数不完整' });
  }

  const keyRecord = db.prepare('SELECT * FROM license_keys WHERE key = ?').get(licenseKey.toUpperCase());
  if (!keyRecord) {
    return res.status(400).json({ message: '无效的许可证密钥' });
  }

  if (keyRecord.expires_at && new Date(keyRecord.expires_at) < new Date()) {
    return res.status(400).json({ message: '许可证已过期' });
  }

  const existing = db.prepare('SELECT * FROM activations WHERE license_key = ? AND machine_id = ?')
    .get(keyRecord.key, machineId);

  if (existing) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare(`UPDATE activations SET token = ?, last_check_at = datetime('now','localtime') WHERE id = ?`)
      .run(token, existing.id);
    return res.json({ token, expiresAt: keyRecord.expires_at });
  }

  const activationCount = db.prepare('SELECT COUNT(*) as c FROM activations WHERE license_key = ? AND deactivated = 0').get(keyRecord.key).c;
  if (activationCount >= keyRecord.max_activations) {
    return res.status(400).json({ message: '许可证激活次数已达上限' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO activations (license_key, machine_id, token) VALUES (?, ?, ?)')
    .run(keyRecord.key, machineId, token);
  res.json({ token, expiresAt: keyRecord.expires_at });
});

// Validate
app.post('/api/validate', (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ message: '参数不完整' });

  const activation = db.prepare(`
    SELECT a.*, k.expires_at as key_expires_at
    FROM activations a JOIN license_keys k ON a.license_key = k.key
    WHERE a.token = ?
  `).get(token);

  if (!activation) {
    return res.json({ valid: false, reason: 'invalid_token' });
  }

  if (activation.deactivated) {
    return res.json({ valid: false, reason: 'deactivated' });
  }

  if (activation.key_expires_at && new Date(activation.key_expires_at) < new Date()) {
    return res.json({ valid: false, reason: 'expired' });
  }

  db.prepare(`UPDATE activations SET last_check_at = datetime('now','localtime') WHERE id = ?`)
    .run(activation.id);
  res.json({ valid: true });
});

// Login
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: '请输入账号密码' });
  }
  const admin = db.prepare('SELECT * FROM admins WHERE username = ?').get(username);
  if (!admin || !bcrypt.compareSync(password, admin.password)) {
    return res.status(401).json({ message: '账号或密码错误' });
  }
  const token = jwt.sign({ id: admin.id, username: admin.username }, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
  res.json({ token, username: admin.username });
});

// Verify token
app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ username: req.admin.username });
});

// Admin page
app.get('/admin', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="zh">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>许可证管理</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,Segoe UI,sans-serif;background:#f5f5f5;color:#333;padding:24px;max-width:1000px;margin:0 auto}
h1{font-size:20px;margin-bottom:20px}
.card{background:#fff;border-radius:8px;padding:20px;margin-bottom:16px;box-shadow:0 1px 3px rgba(0,0,0,.1)}
.row{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px}
label{font-size:13px;color:#666;display:block;margin-bottom:4px}
input,select{padding:6px 10px;border:1px solid #d9d9d9;border-radius:4px;font-size:13px;width:140px}
button{padding:6px 16px;background:#1677ff;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:13px}
button:hover{background:#4096ff}
button.danger{background:#ff4d4f}
button.danger:hover{background:#ff7875}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{padding:8px 12px;text-align:left;border-bottom:1px solid #f0f0f0}
th{background:#fafafa;font-weight:600}
code{background:#f0f0f0;padding:2px 6px;border-radius:3px;font-size:12px}
.badge{padding:2px 8px;border-radius:10px;font-size:11px}
.badge-active{background:#f6ffed;color:#52c41a}
.badge-expired{background:#fff2f0;color:#ff4d4f}
.tabs{display:flex;gap:0;margin-bottom:16px}
.tab{padding:8px 16px;border:1px solid #d9d9d9;background:#fff;cursor:pointer;font-size:13px}
.tab:first-child{border-radius:4px 0 0 4px}
.tab:last-child{border-radius:0 4px 4px 0}
.tab.active{background:#1677ff;color:#fff;border-color:#1677ff}
.toast{position:fixed;top:20px;right:20px;background:#52c41a;color:#fff;padding:10px 20px;border-radius:4px;font-size:13px;display:none;z-index:999}
#loginBox{max-width:360px;margin:80px auto}
#mainApp{display:none}
</style>
</head>
<body>
<div class="toast" id="toast"></div>

<div id="loginBox">
  <div class="card" style="text-align:center">
    <h3 style="margin-bottom:16px">管理员登录</h3>
    <input id="loginUser" placeholder="账号" style="width:100%;margin-bottom:10px;padding:8px 12px;font-size:14px;width:100%;border:1px solid #d9d9d9;border-radius:4px">
    <input id="loginPass" type="password" placeholder="密码" style="width:100%;margin-bottom:12px;padding:8px 12px;font-size:14px;width:100%;border:1px solid #d9d9d9;border-radius:4px">
    <button onclick="doLogin()" style="width:100%;padding:8px">登录</button>
    <p id="loginErr" style="color:#ff4d4f;margin-top:8px;font-size:12px;display:none"></p>
  </div>
</div>

<div id="mainApp">
<h1>暗黑4装备管理系统 - 许可证管理 <span id="loginName" style="font-size:12px;color:#999;margin-left:8px"></span><button onclick="logout()" style="font-size:12px;padding:2px 8px;float:right">退出</button></h1>
<div class="card">
  <h3 style="margin-bottom:12px">生成许可证</h3>
  <div class="row">
    <div><label>数量</label><input id="genCount" type="number" value="1" min="1" max="100"></div>
    <div><label>激活次数</label><input id="genMaxAct" type="number" value="1" min="1"></div>
    <div><label>过期日期</label><input id="genExpiry" type="date"></div>
    <div><label>试用天数</label><input id="genTrial" type="number" value="0" min="0" style="width:80px" onchange="autoExpiry(this.value)"></div>
    <div><label>备注</label><input id="genNotes" placeholder="客户名"></div>
    <button onclick="generateKeys()">生成</button>
  </div>
</div>
<div class="tabs">
  <button class="tab active" onclick="switchTab('keys',this)">许可证列表</button>
  <button class="tab" onclick="switchTab('acts',this)">激活记录</button>
</div>
<div id="tabKeys">
  <table><thead><tr><th>Key</th><th>备注</th><th>激活/上限</th><th>过期</th><th>创建时间</th><th>最后在线</th><th>操作</th></tr></thead><tbody id="keysBody"></tbody></table>
</div>
<div id="tabActs" style="display:none">
  <table><thead><tr><th>许可证</th><th>机器ID</th><th>状态</th><th>激活时间</th><th>最后校验</th><th>备注</th><th>操作</th></tr></thead><tbody id="actsBody"></tbody></table>
</div>
</div>

<script>
var AUTH = sessionStorage.getItem('authToken');
var USER = sessionStorage.getItem('authUser');

function toast(m){var t=document.getElementById('toast');t.textContent=m;t.style.display='block';setTimeout(function(){t.style.display='none'},2000)}

async function api(method,path,body){
  var opts={method:method,headers:Object.assign({'Content-Type':'application/json'}, AUTH?{'Authorization':'Bearer '+AUTH}:{})};
  if(body)opts.body=JSON.stringify(body);
  var r=await fetch(path,opts);
  if(r.status===401){logout();throw new Error('need login')}
  if(!r.ok){var e=await r.json();throw new Error(e.message)}
  return r.json();
}

async function doLogin(){
  var u=document.getElementById('loginUser').value.trim();
  var p=document.getElementById('loginPass').value.trim();
  if(!u||!p)return;
  try{
    var r=await fetch('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});
    if(!r.ok){var e=await r.json();document.getElementById('loginErr').textContent=e.message;document.getElementById('loginErr').style.display='block';return}
    var d=await r.json();
    AUTH=d.token;USER=d.username;
    sessionStorage.setItem('authToken',d.token);sessionStorage.setItem('authUser',d.username);
    document.getElementById('loginBox').style.display='none';
    document.getElementById('mainApp').style.display='block';
    document.getElementById('loginName').textContent='(已登录: '+USER+')';
    document.getElementById('loginErr').style.display='none';
    loadKeys();
  }catch(e){document.getElementById('loginErr').textContent='登录失败';document.getElementById('loginErr').style.display='block'}
}

function logout(){
  sessionStorage.removeItem('authToken');sessionStorage.removeItem('authUser');
  AUTH=null;USER=null;
  document.getElementById('loginBox').style.display='block';
  document.getElementById('mainApp').style.display='none';
}

document.getElementById('loginPass').addEventListener('keydown',function(e){if(e.key==='Enter')doLogin()});

if(AUTH){
  document.getElementById('loginBox').style.display='none';
  document.getElementById('mainApp').style.display='block';
  document.getElementById('loginName').textContent='(已登录: '+USER+')';
  loadKeys();
}

function switchTab(id,el){
  document.querySelectorAll('.tab').forEach(function(t){t.classList.remove('active')});
  el.classList.add('active');
  document.getElementById('tabKeys').style.display=id==='keys'?'':'none';
  document.getElementById('tabActs').style.display=id==='acts'?'':'none';
  if(id==='acts')loadActs();
}

async function generateKeys(){
  var c=+document.getElementById('genCount').value;
  var m=+document.getElementById('genMaxAct').value;
  var e=document.getElementById('genExpiry').value||null;
  var n=document.getElementById('genNotes').value;
  try{
    var d=await api('POST','/api/admin/generate-keys',{count:c,maxActivations:m,expiresAt:e,notes:n});
    document.getElementById('genNotes').value='';
    toast('已生成 '+d.keys.length+' 个许可证');
    loadKeys();
  }catch(e){alert(e.message)}
}

async function loadKeys(){
  var d=await api('GET','/api/admin/keys');
  document.getElementById('keysBody').innerHTML=d.keys.map(function(k){return '<tr>'+
    '<td><code>'+k.key+'</code></td><td>'+((k.notes||'').replace(/</g,'&lt;'))+'</td>'+
    '<td><span class="badge badge-active">'+k.activation_count+'/'+k.max_activations+'</span></td>'+
    '<td>'+(k.expires_at||'永久')+'</td><td>'+k.created_at+'</td><td>'+(k.last_seen||'从未')+'</td>'+
    '<td><button class="danger" onclick="deleteKey('+k.id+')">删除</button></td></tr>';}).join('');
}

async function deleteKey(id){if(!confirm('确定删除？'))return;await api('DELETE','/api/admin/keys/'+id);loadKeys()}

function autoExpiry(days){
  if(days>0){
    var d=new Date();d.setDate(d.getDate()+parseInt(days));
    document.getElementById('genExpiry').value=d.toISOString().split('T')[0];
  }
}

async function loadActs(){
  var d=await api('GET','/api/admin/activations');
  document.getElementById('actsBody').innerHTML=d.activations.map(function(a){return '<tr>'+
    '<td><code>'+a.license_key+'</code></td><td><code style="font-size:11px">'+a.machine_id+'</code></td>'+
    '<td>'+(a.deactivated?'<span class="badge badge-expired">已停用</span>':'<span class="badge badge-active">正常</span>')+'</td>'+
    '<td>'+a.activated_at+'</td><td>'+a.last_check_at+'</td>'+
    '<td><input value="'+((a.notes||'').replace(/"/g,'&quot;'))+'" placeholder="备注" onchange="updateActNote('+a.id+',this.value)" style="border:1px solid #d9d9d9;border-radius:4px;padding:4px 8px;font-size:12px;width:100px"></td>'+
    '<td>'+(a.deactivated
      ?'<button onclick="restoreAct('+a.id+')">恢复</button>'
      :'<button class="danger" onclick="revokeAct('+a.id+')">停用</button>')+'</td></tr>';}).join('');
}

async function updateActNote(id,val){
  await api('PATCH','/api/admin/activations/'+id+'/notes',{notes:val});
  toast('已保存');
}

async function revokeAct(id){if(!confirm('确定停用此激活？客户端将无法使用。'))return;await api('POST','/api/admin/activations/'+id+'/revoke');loadActs()}
async function restoreAct(id){await api('POST','/api/admin/activations/'+id+'/restore');loadActs()}
</script>
</body></html>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Activation server: http://0.0.0.0:${PORT}`);
  console.log(`Admin page: http://0.0.0.0:${PORT}/admin`);
  console.log(`JWT secret hash: ${crypto.createHash('md5').update(JWT_SECRET).digest('hex')}`);
});
