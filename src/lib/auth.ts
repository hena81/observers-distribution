import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getDb } from "./db";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: string;
}

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;

  try {
    const derived = scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function ensureDefaultAdmin(): Promise<void> {
  const db = await getDb();
  const countRes = await db.execute("SELECT COUNT(*) AS cnt FROM users");
  const count = Number(countRes.rows[0]?.cnt ?? 0);
  if (count > 0) return;

  const defaultUsername = process.env.ADMIN_USERNAME?.trim() || "admin";
  const defaultPassword = process.env.ADMIN_PASSWORD?.trim() || "admin123";
  const defaultDisplayName = "مدير النظام";

  await db.execute({
    sql: `INSERT OR IGNORE INTO users (username, display_name, role, password_hash)
          VALUES (?, ?, ?, ?)`,
    args: [defaultUsername, defaultDisplayName, "admin", hashPassword(defaultPassword)],
  });
}

export async function authenticateUser(
  username: string,
  password: string
): Promise<AuthUser | null> {
  await ensureDefaultAdmin();
  const db = await getDb();

  const res = await db.execute({
    sql: `SELECT id, username, display_name, role, password_hash
          FROM users
          WHERE LOWER(username) = LOWER(?)
          LIMIT 1`,
    args: [username.trim()],
  });

  const row = res.rows[0];
  if (!row) return null;

  const passwordHash = String(row.password_hash ?? "");
  if (!verifyPassword(password, passwordHash)) {
    return null;
  }

  return {
    id: Number(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: String(row.role),
  };
}

export async function changeUserPassword(
  userId: number,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  await ensureDefaultAdmin();
  const db = await getDb();

  const res = await db.execute({
    sql: `SELECT id, password_hash FROM users WHERE id = ? LIMIT 1`,
    args: [userId],
  });

  const row = res.rows[0];
  if (!row) {
    return { ok: false, error: "لم يتم العثور على الحساب", status: 404 };
  }

  const storedHash = String(row.password_hash ?? "");
  if (!verifyPassword(currentPassword, storedHash)) {
    return { ok: false, error: "كلمة المرور الحالية غير صحيحة", status: 400 };
  }

  if (verifyPassword(newPassword, storedHash)) {
    return {
      ok: false,
      error: "يجب أن تكون كلمة المرور الجديدة مختلفة عن كلمة المرور الحالية",
      status: 400,
    };
  }

  const newHash = hashPassword(newPassword);
  await db.execute({
    sql: `UPDATE users SET password_hash = ? WHERE id = ?`,
    args: [newHash, userId],
  });

  return { ok: true };
}
