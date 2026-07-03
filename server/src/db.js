import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { DB_PATH } from './utils/paths.js';

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
    phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    created_at DATETIME DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('equipment','unique','rune','aspect','other')),
    price REAL NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 1,
    image TEXT DEFAULT '',
    properties TEXT DEFAULT '{}',
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','listed','sold','settled')),
    source TEXT DEFAULT '',
    note TEXT DEFAULT '',
    created_at DATETIME DEFAULT (datetime('now','localtime')),
    approved_at TEXT DEFAULT '',
    listed_at TEXT DEFAULT '',
    sold_at TEXT DEFAULT '',
    deleted INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
  );
`);

// Insert default settings if empty
const settingsCount = db.prepare('SELECT COUNT(*) as c FROM settings').get().c;
if (settingsCount === 0) {
  db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_provider', 'mock')").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_api_key', '')").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_secret_key', '')").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_api_url', '')").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_model', '')").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_mode', 'general_basic')").run();
  console.log('Inserted default settings.');
}

// Migration: add rejected/sold statuses to existing databases
const tableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
if (tableInfo && !tableInfo.sql.includes("'rejected'")) {
  db.exec(`
    ALTER TABLE items RENAME TO items_old;
    CREATE TABLE items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('equipment','unique','rune','aspect','other')),
      price REAL NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 1,
      image TEXT DEFAULT '',
      properties TEXT DEFAULT '{}',
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','listed','sold','settled')),
      source TEXT DEFAULT '',
      note TEXT DEFAULT '',
      created_at DATETIME DEFAULT (datetime('now','localtime')),
      approved_at TEXT DEFAULT '',
      listed_at TEXT DEFAULT '',
      sold_at TEXT DEFAULT '',
      deleted INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO items (id, name, category, price, stock, image, properties, status, source, note, created_at)
      SELECT id, name, category, price, stock, image, properties, status, source, note, created_at FROM items_old;
    DROP TABLE items_old;
  `);
  console.log('Migrated: added rejected/sold statuses.');
}

// Migration: add timestamp columns to existing databases
const hasTimestamps = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
if (hasTimestamps && !hasTimestamps.sql.includes('approved_at')) {
  db.exec(`ALTER TABLE items ADD COLUMN approved_at TEXT DEFAULT ''`);
  db.exec(`ALTER TABLE items ADD COLUMN listed_at TEXT DEFAULT ''`);
  db.exec(`ALTER TABLE items ADD COLUMN sold_at TEXT DEFAULT ''`);
  console.log('Migrated: added timestamp columns.');
}

// Migration: add deleted flag for soft delete
const hasDeleted = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
if (hasDeleted && !hasDeleted.sql.includes('deleted INTEGER')) {
  db.exec(`ALTER TABLE items ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0`);
  console.log('Migrated: added deleted column.');
}

// Migration: add settled status + settled_at
const settledCheck = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
if (settledCheck && !settledCheck.sql.includes('settled_at')) {
  db.exec(`
    ALTER TABLE items RENAME TO items_old2;
    CREATE TABLE items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('equipment','unique','rune','aspect','other')),
      price REAL NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 1,
      image TEXT DEFAULT '',
      properties TEXT DEFAULT '{}',
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','listed','sold','settled')),
      source TEXT DEFAULT '',
      note TEXT DEFAULT '',
      created_at DATETIME DEFAULT (datetime('now','localtime')),
      approved_at TEXT DEFAULT '',
      listed_at TEXT DEFAULT '',
      sold_at TEXT DEFAULT '',
      settled_at TEXT DEFAULT '',
      deleted INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO items SELECT id, name, category, price, stock, image, properties, status, source, note, created_at, approved_at, listed_at, sold_at, '', deleted FROM items_old2;
    DROP TABLE items_old2;
  `);
  console.log('Migrated: added settled status + settled_at.');
}
// Migration: add auction status
const auctionCheck = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
if (auctionCheck && !auctionCheck.sql.includes('auction')) {
  db.exec(`
    ALTER TABLE items RENAME TO items_old3;
    CREATE TABLE items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('equipment','unique','rune','aspect','other')),
      price REAL NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 1,
      image TEXT DEFAULT '',
      properties TEXT DEFAULT '{}',
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','listed','sold','settled','auction')),
      source TEXT DEFAULT '',
      note TEXT DEFAULT '',
      created_at DATETIME DEFAULT (datetime('now','localtime')),
      approved_at TEXT DEFAULT '',
      listed_at TEXT DEFAULT '',
      sold_at TEXT DEFAULT '',
      settled_at TEXT DEFAULT '',
      auctioned_at TEXT DEFAULT '',
      deleted INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO items SELECT id, name, category, price, stock, image, properties, status, source, note, created_at, approved_at, listed_at, sold_at, settled_at, '', deleted FROM items_old3;
    DROP TABLE items_old3;
  `);
  console.log('Migrated: added auction status.');
}

  // Migration: add permissions column to users
  const hasPerms = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (hasPerms && !hasPerms.sql.includes('permissions')) {
    db.exec(`ALTER TABLE users ADD COLUMN permissions TEXT DEFAULT '{}'`);
    // Give admin full permissions
    db.prepare(`UPDATE users SET permissions = ? WHERE username = ?`).run(JSON.stringify({upload:true,view:{source:true,price:true,status:true},edit:true,delete:true}), 'admin');
    console.log('Migrated: added permissions column.');
  }

  // Migration: add code column to users
  const hasUserCode = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (hasUserCode && !hasUserCode.sql.includes('code')) {
    db.exec(`ALTER TABLE users ADD COLUMN code TEXT DEFAULT ''`);
    // Generate codes for existing users: U-YYMMDD-NNNN
    const allUsers = db.prepare('SELECT id, created_at FROM users').all();
    for (const u of allUsers) {
      const d = u.created_at ? new Date(u.created_at) : new Date();
      const yy = String(d.getFullYear()).slice(2);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const seq = String(u.id).padStart(4, '0');
      db.prepare('UPDATE users SET code = ? WHERE id = ?').run(`U-${yy}${mm}${dd}-${seq}`, u.id);
    }
    console.log('Migrated: added code column to users.');
  }

  // Migration: add code column to items (unique serial number)
  const hasCode = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
  if (hasCode && !hasCode.sql.includes('code')) {
    db.exec(`ALTER TABLE items ADD COLUMN code TEXT DEFAULT ''`);
    console.log('Migrated: added code column.');
  }

  // Migration: add restored flag
  const hasRestored = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
  if (hasRestored && !hasRestored.sql.includes('restored')) {
    db.exec(`ALTER TABLE items ADD COLUMN restored INTEGER NOT NULL DEFAULT 0`);
    console.log('Migrated: added restored column.');
  }

  // Migration: add ocr_secret_key setting
  const hasSecretKey = db.prepare("SELECT value FROM settings WHERE key = 'ocr_secret_key'").get();
  if (!hasSecretKey) {
    db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_secret_key', '')").run();
    console.log('Migrated: added ocr_secret_key setting.');
  }

  // Migration: add active + is_owner columns to users
  const hasOwner = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (hasOwner && !hasOwner.sql.includes('is_owner')) {
    db.exec(`ALTER TABLE users ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0`);
    db.exec(`ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1`);
    console.log('Migrated: added is_owner + active columns.');
  }

  // Migration: add ocr_mode setting
  const hasOcrMode = db.prepare("SELECT value FROM settings WHERE key = 'ocr_mode'").get();
  if (!hasOcrMode) {
    db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_mode', 'general_basic')").run();
    console.log('Migrated: added ocr_mode setting.');
  }

  // Migration: v4 categories — equipment / rune / seal / other (drop unique, rename aspect→seal)
  const catCheck = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
  if (catCheck && (catCheck.sql.includes("'unique'") || catCheck.sql.includes("'aspect'"))) {
    db.exec(`
      ALTER TABLE items RENAME TO items_cat;
      CREATE TABLE items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL CHECK(category IN ('equipment','rune','seal','other')),
        price REAL NOT NULL DEFAULT 0,
        stock INTEGER NOT NULL DEFAULT 1,
        image TEXT DEFAULT '',
        properties TEXT DEFAULT '{}',
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','listed','sold','settled','auction')),
        source TEXT DEFAULT '',
        note TEXT DEFAULT '',
        code TEXT DEFAULT '',
        created_at DATETIME DEFAULT (datetime('now','localtime')),
        approved_at TEXT DEFAULT '',
        listed_at TEXT DEFAULT '',
        sold_at TEXT DEFAULT '',
        settled_at TEXT DEFAULT '',
        auctioned_at TEXT DEFAULT '',
        restored INTEGER NOT NULL DEFAULT 0,
        deleted INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO items SELECT id, name,
        CASE category WHEN 'unique' THEN 'equipment' WHEN 'aspect' THEN 'seal' ELSE category END,
        price, stock, image, properties, status, source, note, code,
        created_at, approved_at, listed_at, sold_at, settled_at, auctioned_at, restored, deleted
      FROM items_cat;
      DROP TABLE items_cat;
    `);
    console.log('Migrated: v4 categories (equipment/rune/seal/other).');
  }

  // Migration: daily upload limit
  const userCols = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (userCols && !userCols.sql.includes('daily_upload_limit')) {
    db.exec(`ALTER TABLE users ADD COLUMN daily_upload_limit INTEGER NOT NULL DEFAULT 0`);
    console.log('Migrated: daily_upload_limit.');
  }

  // Migration: invite_codes table
  db.exec(`
    CREATE TABLE IF NOT EXISTS invite_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      used_by INTEGER DEFAULT NULL,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT (datetime('now','localtime'))
    );
  `);

// Auto-seed default users if first run
const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
if (userCount === 0) {
  const adminHash = bcrypt.hashSync('admin123', 10);
  db.prepare('INSERT INTO users (username, password, role, is_owner) VALUES (?,?,?,1)').run('admin', adminHash, 'admin');
  const userHash = bcrypt.hashSync('user123', 10);
  db.prepare('INSERT INTO users (username, password, role) VALUES (?,?,?)').run('user', userHash, 'user');
  console.log('Auto-seeded default users: admin/admin123, user/user123');
}

export default db;
