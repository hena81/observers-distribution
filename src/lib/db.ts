import fs from "node:fs";
import path from "node:path";
import { createClient, type Client, type Transaction } from "@libsql/client";

export type SqlExecutor = Pick<Client, "execute">;

let dbInstance: Client | null = null;
let initPromise: Promise<Client> | null = null;
let currentDbKey: string | null = null;

interface DbConfig {
  key: string;
  url: string;
  authToken?: string;
  isLocalFile: boolean;
  localFilePath?: string;
}

function resolveDbConfig(): DbConfig {
  if (process.env.PROCTOR_DB_PATH) {
    const custom = process.env.PROCTOR_DB_PATH;
    if (custom === ":memory:") {
      return { key: ":memory:", url: ":memory:", isLocalFile: false };
    }
    const resolved = path.resolve(custom);
    return {
      key: `file:${resolved}`,
      url: `file:${resolved}`,
      isLocalFile: true,
      localFilePath: resolved,
    };
  }

  const remoteUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (remoteUrl) {
    const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
    return {
      key: `${remoteUrl}|${authToken ?? ""}`,
      url: remoteUrl,
      authToken,
      isLocalFile: remoteUrl.startsWith("file:"),
    };
  }

  const localPath = path.join(process.cwd(), "data", "proctor.db");
  return {
    key: `file:${localPath}`,
    url: `file:${localPath}`,
    isLocalFile: true,
    localFilePath: localPath,
  };
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    civil_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    subject TEXT NOT NULL,
    nationality TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS halls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    grade TEXT NOT NULL,
    capacity INTEGER,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_date TEXT NOT NULL,
    day_name TEXT NOT NULL,
    period TEXT NOT NULL,
    grade TEXT NOT NULL,
    subject TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(exam_date, period, grade)
  )`,
  `CREATE TABLE IF NOT EXISTS hall_schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hall_id INTEGER NOT NULL,
    exam_date TEXT NOT NULL,
    period TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (hall_id) REFERENCES halls(id) ON DELETE CASCADE,
    UNIQUE(hall_id, exam_date, period)
  )`,
  `CREATE TABLE IF NOT EXISTS exclusions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL,
    hall_id INTEGER NOT NULL,
    reason TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
    FOREIGN KEY (hall_id) REFERENCES halls(id) ON DELETE CASCADE,
    UNIQUE(teacher_id, hall_id)
  )`,
  `CREATE TABLE IF NOT EXISTS assignments (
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
  )`,
  `CREATE TABLE IF NOT EXISTS reserves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_date TEXT NOT NULL,
    day_name TEXT NOT NULL,
    teacher_id INTEGER NOT NULL,
    FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
    UNIQUE(exam_date, teacher_id)
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
];

async function initSchema(db: Client, isLocalFile: boolean): Promise<void> {
  if (isLocalFile) {
    await db.execute("PRAGMA journal_mode = WAL");
  }
  await db.batch(SCHEMA_STATEMENTS, "write");
}

export async function getDb(): Promise<Client> {
  const cfg = resolveDbConfig();
  if (initPromise && currentDbKey === cfg.key) {
    return initPromise;
  }

  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors
    }
    dbInstance = null;
    initPromise = null;
  }

  if (cfg.localFilePath) {
    const dir = path.dirname(cfg.localFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const client = createClient({
    url: cfg.url,
    authToken: cfg.authToken,
    timeout: cfg.isLocalFile ? 5000 : undefined,
  });

  currentDbKey = cfg.key;
  dbInstance = client;
  initPromise = initSchema(client, cfg.isLocalFile)
    .then(() => client)
    .catch((err) => {
      initPromise = null;
      currentDbKey = null;
      throw err;
    });

  return initPromise;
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
  initPromise = null;
  currentDbKey = null;
}

export async function runInTransaction<T>(
  db: Client,
  fn: (tx: Transaction) => Promise<T>
): Promise<T> {
  const tx = await db.transaction("write");
  try {
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    tx.close();
  }
}
