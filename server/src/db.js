import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '..', 'data.db');

const db = new Database(dbPath);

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
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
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
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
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
  db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_api_url', '')").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('ocr_model', '')").run();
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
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
if (settledCheck && !settledCheck.sql.includes("'settled'")) {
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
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

export default db;
