const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const dbPath = process.env.DATABASE_PATH || './data/nigeria.sqlite';
fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    discord_id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    display_name TEXT NOT NULL,
    rp_name TEXT,
    game_id TEXT,
    joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    registered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS shifts (
    discord_id TEXT PRIMARY KEY REFERENCES members(discord_id) ON DELETE CASCADE,
    shift_name TEXT NOT NULL CHECK (shift_name IN ('Manhã', 'Tarde', 'Noite')),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

// Safe upgrades for databases created by an earlier version.
const columns = db.prepare('PRAGMA table_info(members)').all().map((column) => column.name);
if (!columns.includes('rp_name')) db.exec('ALTER TABLE members ADD COLUMN rp_name TEXT');
if (!columns.includes('game_id')) db.exec('ALTER TABLE members ADD COLUMN game_id TEXT');

module.exports = db;
