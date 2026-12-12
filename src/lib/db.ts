import fs from "node:fs";
import path from "node:path";

interface StatementSync {
  all(...params: unknown[]): Record<string, unknown>[];
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): { lastInsertRowid: number | bigint; changes: number | bigint };
}

export interface DatabaseSyncLike {
  exec(sql: string): void;
  prepare(sql: string): StatementSync;
  close(): void;
}

const sqliteModule = process.getBuiltinModule("node:sqlite") as {
  DatabaseSync: new (filename: string) => DatabaseSyncLike;
};

let dbInstance: DatabaseSyncLike | null = null;
let currentDbPath: string | null = null;

function resolveDbPath(): string {
  if (process.env.PROCTOR_DB_PATH) {
    return process.env.PROCTOR_DB_PATH;
  }
  return path.join(process.cwd(), "data", "proctor.db");
}

function initSchema(db: DatabaseSyncLike): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      civil_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      subject TEXT NOT NULL,
      nationality TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS halls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      grade TEXT NOT NULL,
      capacity INTEGER,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS exams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_date TEXT NOT NULL,
      day_name TEXT NOT NULL,
      period TEXT NOT NULL,
      grade TEXT NOT NULL,
      subject TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(exam_date, period, grade)
    );

    CREATE TABLE IF NOT EXISTS hall_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hall_id INTEGER NOT NULL,
      exam_date TEXT NOT NULL,
      period TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (hall_id) REFERENCES halls(id) ON DELETE CASCADE,
      UNIQUE(hall_id, exam_date, period)
    );

    CREATE TABLE IF NOT EXISTS exclusions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL,
      hall_id INTEGER NOT NULL,
      reason TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
      FOREIGN KEY (hall_id) REFERENCES halls(id) ON DELETE CASCADE,
      UNIQUE(teacher_id, hall_id)
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_date TEXT NOT NULL,
      day_name TEXT NOT NULL,
      period TEXT NOT NULL,
      hall_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      teacher1_id INTEGER,
      teacher2_id INTEGER,
      warnings TEXT NOT NULL DEFAULT '[]',
      is_manual INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (hall_id) REFERENCES halls(id) ON DELETE CASCADE,
      FOREIGN KEY (teacher1_id) REFERENCES teachers(id) ON DELETE SET NULL,
      FOREIGN KEY (teacher2_id) REFERENCES teachers(id) ON DELETE SET NULL,
      UNIQUE(exam_date, period, hall_id)
    );

    CREATE TABLE IF NOT EXISTS reserves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_date TEXT NOT NULL,
      day_name TEXT NOT NULL,
      teacher_id INTEGER NOT NULL,
      FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
      UNIQUE(exam_date, teacher_id)
    );
  `);
}

export function getDb(): DatabaseSyncLike {
  const targetPath = resolveDbPath();
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }

  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors
    }
    dbInstance = null;
  }

  if (targetPath !== ":memory:") {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new sqliteModule.DatabaseSync(targetPath);
  initSchema(db);
  dbInstance = db;
  currentDbPath = targetPath;
  return db;
}

export function resetDbForTests(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
  }
  dbInstance = null;
  currentDbPath = null;
}

export function runInTransaction<T>(db: DatabaseSyncLike, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
