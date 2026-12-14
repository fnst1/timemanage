import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.resolve(__dirname, '../data');
fs.mkdirSync(dataDir, { recursive: true });

export const DB_PATH = path.join(dataDir, 'timemanage.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#3b82f6',
    icon TEXT NOT NULL DEFAULT 'briefcase',
    sort_order INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS time_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    duration_sec INTEGER NOT NULL,
    mode TEXT NOT NULL DEFAULT 'manual',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (category_id) REFERENCES categories(id)
  );

  CREATE INDEX IF NOT EXISTS idx_time_entries_date ON time_entries(date);
  CREATE INDEX IF NOT EXISTS idx_time_entries_start ON time_entries(start_ms);

  CREATE TABLE IF NOT EXISTS active_timer (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    is_running INTEGER NOT NULL DEFAULT 0,
    is_paused INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL DEFAULT '',
    category_id INTEGER,
    mode TEXT NOT NULL DEFAULT 'stopwatch',
    pomodoro_minutes INTEGER NOT NULL DEFAULT 25,
    started_at_ms INTEGER,
    accumulated_sec INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS daily_notes (
    date TEXT PRIMARY KEY,
    content TEXT NOT NULL DEFAULT '',
    mood TEXT NOT NULL DEFAULT 'good',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS ai_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    provider TEXT NOT NULL DEFAULT 'gemini',
    base_url TEXT NOT NULL DEFAULT 'https://generativelanguage.googleapis.com/v1beta/openai',
    api_key TEXT NOT NULL DEFAULT '',
    model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS ai_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

// Seed default categories if empty
const catCount = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
if (catCount.count === 0) {
  const defaultCategories = [
    { name: '工作', color: '#3b82f6', icon: 'briefcase', sort_order: 1 },
    { name: '学习', color: '#8b5cf6', icon: 'book-open', sort_order: 2 },
    { name: '运动', color: '#10b981', icon: 'dumbbell', sort_order: 3 },
    { name: '阅读', color: '#f59e0b', icon: 'book', sort_order: 4 },
    { name: '娱乐', color: '#ec4899', icon: 'gamepad-2', sort_order: 5 },
    { name: '生活', color: '#64748b', icon: 'coffee', sort_order: 6 },
  ];
  const insertCat = db.prepare(
    'INSERT INTO categories (name, color, icon, sort_order) VALUES (?, ?, ?, ?)'
  );
  for (const c of defaultCategories) {
    insertCat.run(c.name, c.color, c.icon, c.sort_order);
  }
}

// Ensure singleton rows exist
const timerRow = db.prepare('SELECT id FROM active_timer WHERE id = 1').get();
if (!timerRow) {
  const firstCat = db.prepare('SELECT id FROM categories ORDER BY sort_order ASC LIMIT 1').get() as
    | { id: number }
    | undefined;
  db.prepare(
    'INSERT INTO active_timer (id, category_id) VALUES (1, ?)'
  ).run(firstCat?.id ?? 1);
}

const aiRow = db.prepare('SELECT id FROM ai_settings WHERE id = 1').get();
if (!aiRow) {
  db.prepare('INSERT INTO ai_settings (id) VALUES (1)').run();
}
