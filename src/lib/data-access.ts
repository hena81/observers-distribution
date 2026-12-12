import type { InStatement, Row } from "@libsql/client";
import { getDb, runInTransaction, type SqlExecutor } from "./db";
import {
  generateDistribution,
  recomputeAllAssignmentWarnings,
} from "./distribution-engine";
import { getArabicDayName, normalizePeriod } from "./normalize";
import type {
  Assignment,
  AssignmentWarning,
  Exam,
  Exclusion,
  Hall,
  HallSchedule,
  Reserve,
  Teacher,
  TeacherStats,
} from "./types";

function mapRows<T>(rows: Row[]): T[] {
  return rows.map((r) => ({ ...r })) as unknown as T[];
}

function mapFirstRow<T>(rows: Row[]): T | undefined {
  return rows[0] ? ({ ...rows[0] } as unknown as T) : undefined;
}

export async function listTeachers(executor?: SqlExecutor): Promise<Teacher[]> {
  const db = executor ?? (await getDb());
  const res = await db.execute(
    "SELECT id, civil_id, name, subject, nationality, created_at FROM teachers ORDER BY name ASC"
  );
  return mapRows<Teacher>(res.rows);
}

export async function createOrUpdateTeacher(input: {
  id?: number;
  civil_id: string;
  name: string;
  subject: string;
  nationality: string;
}): Promise<Teacher> {
  const db = await getDb();
  const civilId = input.civil_id.trim();
  const name = input.name.trim();
  const subject = input.subject.trim();
  const nationality = input.nationality.trim();

  if (input.id) {
    await db.execute({
      sql: "UPDATE teachers SET civil_id = ?, name = ?, subject = ?, nationality = ? WHERE id = ?",
      args: [civilId, name, subject, nationality, input.id],
    });
    const res = await db.execute({
      sql: "SELECT * FROM teachers WHERE id = ?",
      args: [input.id],
    });
    return mapFirstRow<Teacher>(res.rows)!;
  }

  await db.execute({
    sql: `INSERT INTO teachers (civil_id, name, subject, nationality)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(civil_id) DO UPDATE SET
            name = excluded.name,
            subject = excluded.subject,
            nationality = excluded.nationality`,
    args: [civilId, name, subject, nationality],
  });

  const res = await db.execute({
    sql: "SELECT * FROM teachers WHERE civil_id = ?",
    args: [civilId],
  });
  return mapFirstRow<Teacher>(res.rows)!;
}

export async function bulkUpsertTeachers(
  rows: Array<{ civil_id: string; name: string; subject: string; nationality: string }>,
  replaceAll = false
): Promise<{ insertedOrUpdated: number; skipped: number }> {
  const db = await getDb();
  let count = 0;
  let skipped = 0;
  const stmts: InStatement[] = [];

  if (replaceAll) {
    stmts.push("DELETE FROM teachers");
  }

  const upsertSql = `INSERT INTO teachers (civil_id, name, subject, nationality)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(civil_id) DO UPDATE SET
       name = excluded.name,
       subject = excluded.subject,
       nationality = excluded.nationality`;

  for (const r of rows) {
    const civilId = String(r.civil_id ?? "").trim();
    const name = String(r.name ?? "").trim();
    const subject = String(r.subject ?? "").trim();
    const nationality = String(r.nationality ?? "").trim();
    if (!civilId || !name || !subject || !nationality) {
      skipped++;
      continue;
    }
    stmts.push({ sql: upsertSql, args: [civilId, name, subject, nationality] });
    count++;
  }

  if (stmts.length > 0) {
    await db.batch(stmts, "write");
  }

  return { insertedOrUpdated: count, skipped };
}

export async function removeTeacher(id: number): Promise<void> {
  const db = await getDb();
  await db.execute({ sql: "DELETE FROM teachers WHERE id = ?", args: [id] });
}

export async function clearAllTeachers(): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM teachers");
}

export async function listHalls(): Promise<Hall[]> {
  const db = await getDb();
  const res = await db.execute(
    "SELECT id, name, grade, capacity, notes, created_at FROM halls ORDER BY grade ASC, name ASC"
  );
  return mapRows<Hall>(res.rows);
}

export async function createOrUpdateHall(input: {
  id?: number;
  name: string;
  grade: string;
  capacity?: number | null;
  notes?: string | null;
}): Promise<Hall> {
  const db = await getDb();
  const name = input.name.trim();
  const grade = input.grade.trim();
  const capacity = input.capacity ?? null;
  const notes = input.notes ? input.notes.trim() : null;

  if (input.id) {
    await db.execute({
      sql: "UPDATE halls SET name = ?, grade = ?, capacity = ?, notes = ? WHERE id = ?",
      args: [name, grade, capacity, notes, input.id],
    });
    const res = await db.execute({
      sql: "SELECT * FROM halls WHERE id = ?",
      args: [input.id],
    });
    return mapFirstRow<Hall>(res.rows)!;
  }

  const insertRes = await db.execute({
    sql: "INSERT INTO halls (name, grade, capacity, notes) VALUES (?, ?, ?, ?)",
    args: [name, grade, capacity, notes],
  });
  const res = await db.execute({
    sql: "SELECT * FROM halls WHERE id = ?",
    args: [Number(insertRes.lastInsertRowid)],
  });
  return mapFirstRow<Hall>(res.rows)!;
}

export async function removeHall(id: number): Promise<void> {
  const db = await getDb();
  await db.execute({ sql: "DELETE FROM halls WHERE id = ?", args: [id] });
}

export async function clearAllHalls(): Promise<void> {
  const db = await getDb();
  await db.batch(
    [
      "DELETE FROM assignments",
      "DELETE FROM reserves",
      "DELETE FROM exclusions",
      "DELETE FROM hall_schedules",
      "DELETE FROM halls",
    ],
    "write"
  );
}

export async function listExams(): Promise<Exam[]> {
  const db = await getDb();
  const res = await db.execute(
    "SELECT id, exam_date, day_name, period, grade, subject, created_at FROM exams ORDER BY exam_date ASC, period ASC, grade ASC"
  );
  return mapRows<Exam>(res.rows);
}

export async function createOrUpdateExam(input: {
  id?: number;
  exam_date: string;
  day_name?: string;
  period: string;
  grade: string;
  subject: string;
}): Promise<Exam> {
  const db = await getDb();
  const examDate = input.exam_date.trim();
  const dayName = (input.day_name || getArabicDayName(examDate)).trim();
  const period = normalizePeriod(input.period);
  const grade = input.grade.trim();
  const subject = input.subject.trim();

  if (input.id) {
    await db.execute({
      sql: "UPDATE exams SET exam_date = ?, day_name = ?, period = ?, grade = ?, subject = ? WHERE id = ?",
      args: [examDate, dayName, period, grade, subject, input.id],
    });
    const res = await db.execute({
      sql: "SELECT * FROM exams WHERE id = ?",
      args: [input.id],
    });
    return mapFirstRow<Exam>(res.rows)!;
  }

  await db.execute({
    sql: `INSERT INTO exams (exam_date, day_name, period, grade, subject)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(exam_date, period, grade) DO UPDATE SET
            day_name = excluded.day_name,
            subject = excluded.subject`,
    args: [examDate, dayName, period, grade, subject],
  });

  const res = await db.execute({
    sql: "SELECT * FROM exams WHERE exam_date = ? AND period = ? AND grade = ?",
    args: [examDate, period, grade],
  });
  return mapFirstRow<Exam>(res.rows)!;
}

export async function bulkUpsertExams(
  rows: Array<{
    exam_date: string;
    day_name?: string;
    period?: string;
    grade: string;
    subject: string;
  }>,
  replaceAll = false
): Promise<{ insertedOrUpdated: number; skipped: number }> {
  const db = await getDb();
  let count = 0;
  let skipped = 0;
  const stmts: InStatement[] = [];

  if (replaceAll) {
    stmts.push("DELETE FROM exams");
  }

  const upsertSql = `INSERT INTO exams (exam_date, day_name, period, grade, subject)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(exam_date, period, grade) DO UPDATE SET
       day_name = excluded.day_name,
       subject = excluded.subject`;

  for (const r of rows) {
    const examDate = String(r.exam_date ?? "").trim();
    const grade = String(r.grade ?? "").trim();
    const subject = String(r.subject ?? "").trim();
    if (!examDate || !grade || !subject) {
      skipped++;
      continue;
    }
    const dayName = (r.day_name && String(r.day_name).trim()) || getArabicDayName(examDate);
    const period = normalizePeriod(r.period);
    stmts.push({ sql: upsertSql, args: [examDate, dayName, period, grade, subject] });
    count++;
  }

  if (stmts.length > 0) {
    await db.batch(stmts, "write");
  }

  return { insertedOrUpdated: count, skipped };
}

export async function removeExam(id: number): Promise<void> {
  const db = await getDb();
  await db.execute({ sql: "DELETE FROM exams WHERE id = ?", args: [id] });
}

export async function clearAllExams(): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM exams");
}

export async function listHallSchedules(): Promise<HallSchedule[]> {
  const db = await getDb();
  const res = await db.execute("SELECT id, hall_id, exam_date, period, is_active FROM hall_schedules");
  return mapRows<HallSchedule>(res.rows);
}

export async function upsertHallSchedulesBatch(
  items: Array<{ hall_id: number; exam_date: string; period: string; is_active: boolean }>
): Promise<void> {
  if (items.length === 0) return;
  const db = await getDb();
  const sql = `INSERT INTO hall_schedules (hall_id, exam_date, period, is_active)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(hall_id, exam_date, period) DO UPDATE SET
       is_active = excluded.is_active`;
  const stmts: InStatement[] = items.map((item) => ({
    sql,
    args: [item.hall_id, item.exam_date, normalizePeriod(item.period), item.is_active ? 1 : 0],
  }));
  await db.batch(stmts, "write");
}

export async function listExclusions(executor?: SqlExecutor): Promise<Exclusion[]> {
  const db = executor ?? (await getDb());
  const res = await db.execute(
    `SELECT e.id, e.teacher_id, e.hall_id, e.reason,
            t.name AS teacher_name, t.civil_id AS teacher_civil_id, t.subject AS teacher_subject,
            h.name AS hall_name, h.grade AS hall_grade
     FROM exclusions e
     JOIN teachers t ON t.id = e.teacher_id
     JOIN halls h ON h.id = e.hall_id
     ORDER BY h.name ASC, t.name ASC`
  );
  return mapRows<Exclusion>(res.rows);
}

export async function addExclusionsBatch(
  teacherIds: number[],
  hallIds: number[],
  reason?: string
): Promise<number> {
  const db = await getDb();
  const sql = `INSERT INTO exclusions (teacher_id, hall_id, reason)
     VALUES (?, ?, ?)
     ON CONFLICT(teacher_id, hall_id) DO UPDATE SET reason = excluded.reason`;
  const reasonVal = reason?.trim() || null;
  const stmts: InStatement[] = [];
  for (const tid of teacherIds) {
    for (const hid of hallIds) {
      stmts.push({ sql, args: [tid, hid, reasonVal] });
    }
  }
  if (stmts.length > 0) {
    await db.batch(stmts, "write");
  }
  return stmts.length;
}

export async function addExclusionIfMissing(
  teacherId: number,
  hallId: number,
  reason: string
): Promise<void> {
  const db = await getDb();
  await db.execute({
    sql: "INSERT OR IGNORE INTO exclusions (teacher_id, hall_id, reason) VALUES (?, ?, ?)",
    args: [teacherId, hallId, reason],
  });
}

export async function removeExclusion(id: number): Promise<void> {
  const db = await getDb();
  await db.execute({ sql: "DELETE FROM exclusions WHERE id = ?", args: [id] });
}

export async function clearAllExclusions(): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM exclusions");
}

export async function listAssignments(executor?: SqlExecutor): Promise<Assignment[]> {
  const db = executor ?? (await getDb());
  const res = await db.execute(
    `SELECT a.*,
            h.name AS hall_name, h.grade AS hall_grade,
            t1.name AS teacher1_name, t1.civil_id AS teacher1_civil_id,
            t1.subject AS teacher1_subject, t1.nationality AS teacher1_nationality,
            t2.name AS teacher2_name, t2.civil_id AS teacher2_civil_id,
            t2.subject AS teacher2_subject, t2.nationality AS teacher2_nationality
     FROM assignments a
     JOIN halls h ON h.id = a.hall_id
     LEFT JOIN teachers t1 ON t1.id = a.teacher1_id
     LEFT JOIN teachers t2 ON t2.id = a.teacher2_id
     ORDER BY a.exam_date ASC, a.period ASC, h.name ASC`
  );

  const rows = mapRows<Omit<Assignment, "warnings"> & { warnings: string }>(res.rows);
  return rows.map((r) => ({
    ...r,
    warnings: parseWarnings(r.warnings),
  }));
}

function parseWarnings(raw: string | null | undefined): AssignmentWarning[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function listReserves(): Promise<Reserve[]> {
  const db = await getDb();
  const res = await db.execute(
    `SELECT r.*,
            t.name AS teacher_name, t.civil_id AS teacher_civil_id,
            t.subject AS teacher_subject, t.nationality AS teacher_nationality
     FROM reserves r
     JOIN teachers t ON t.id = r.teacher_id
     ORDER BY r.exam_date ASC, t.name ASC`
  );
  return mapRows<Reserve>(res.rows);
}

export async function clearAllDistribution(): Promise<void> {
  const db = await getDb();
  await db.batch(["DELETE FROM assignments", "DELETE FROM reserves"], "write");
}

export async function executeAutoDistribution(targetDate?: string) {
  const db = await getDb();
  const [teachers, halls, exams, hallSchedules, exclusions, existingAssignments, existingReserves] =
    await Promise.all([
      listTeachers(),
      listHalls(),
      listExams(),
      listHallSchedules(),
      listExclusions(),
      targetDate ? listAssignments() : Promise.resolve([]),
      targetDate ? listReserves() : Promise.resolve([]),
    ]);

  const result = generateDistribution({
    teachers,
    halls,
    exams,
    hallSchedules,
    exclusions,
    targetDate,
    existingAssignments,
    existingReserves,
  });

  const stmts: InStatement[] = [];
  if (targetDate) {
    stmts.push({ sql: "DELETE FROM assignments WHERE exam_date = ?", args: [targetDate] });
    stmts.push({ sql: "DELETE FROM reserves WHERE exam_date = ?", args: [targetDate] });
  } else {
    stmts.push("DELETE FROM assignments");
    stmts.push("DELETE FROM reserves");
  }

  const insertAssignmentSql = `INSERT INTO assignments (
     exam_date, day_name, period, hall_id, subject,
     teacher1_id, teacher2_id, warnings, is_manual
   ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`;

  for (const a of result.assignments) {
    stmts.push({
      sql: insertAssignmentSql,
      args: [
        a.exam_date,
        a.day_name,
        a.period,
        a.hall_id,
        a.subject,
        a.teacher1_id,
        a.teacher2_id,
        JSON.stringify(a.warnings),
      ],
    });
  }

  const insertReserveSql = `INSERT INTO reserves (exam_date, day_name, teacher_id) VALUES (?, ?, ?)`;
  for (const r of result.reserves) {
    stmts.push({
      sql: insertReserveSql,
      args: [r.exam_date, r.day_name, r.teacher_id],
    });
  }

  await db.batch(stmts, "write");

  const [assignments, reserves] = await Promise.all([listAssignments(), listReserves()]);
  return {
    ...result,
    assignments,
    reserves,
  };
}

export async function updateAssignmentManually(
  assignmentId: number,
  teacher1Id: number | null,
  teacher2Id: number | null
): Promise<{ assignments: Assignment[]; reserves: Reserve[] }> {
  const db = await getDb();

  const currentRes = await db.execute({
    sql: "SELECT * FROM assignments WHERE id = ?",
    args: [assignmentId],
  });
  const current = mapFirstRow<Assignment>(currentRes.rows);

  if (!current) {
    throw new Error("لم يتم العثور على سجل التوزيع المطلوب.");
  }

  await runInTransaction(db, async (tx) => {
    await tx.execute({
      sql: `UPDATE assignments
            SET teacher1_id = ?, teacher2_id = ?, is_manual = 1, updated_at = datetime('now')
            WHERE id = ?`,
      args: [teacher1Id, teacher2Id, assignmentId],
    });

    // Recompute reserves for that exam_date
    const teachers = await listTeachers(tx);
    const dayRes = await tx.execute({
      sql: "SELECT teacher1_id, teacher2_id FROM assignments WHERE exam_date = ?",
      args: [current.exam_date],
    });
    const dayAssignments = mapRows<{
      teacher1_id: number | null;
      teacher2_id: number | null;
    }>(dayRes.rows);

    const assignedToday = new Set<number>();
    for (const row of dayAssignments) {
      if (row.teacher1_id) assignedToday.add(row.teacher1_id);
      if (row.teacher2_id) assignedToday.add(row.teacher2_id);
    }

    await tx.execute({
      sql: "DELETE FROM reserves WHERE exam_date = ?",
      args: [current.exam_date],
    });
    for (const t of teachers) {
      if (!assignedToday.has(t.id)) {
        await tx.execute({
          sql: "INSERT INTO reserves (exam_date, day_name, teacher_id) VALUES (?, ?, ?)",
          args: [current.exam_date, current.day_name, t.id],
        });
      }
    }

    // Recompute warnings across all assignments
    const allAssignments = await listAssignments(tx);
    const exclusions = await listExclusions(tx);
    const warningsMap = recomputeAllAssignmentWarnings(allAssignments, teachers, exclusions);
    for (const [id, warns] of warningsMap.entries()) {
      await tx.execute({
        sql: "UPDATE assignments SET warnings = ? WHERE id = ?",
        args: [JSON.stringify(warns), id],
      });
    }
  });

  const [assignments, reserves] = await Promise.all([listAssignments(), listReserves()]);
  return {
    assignments,
    reserves,
  };
}

export async function getTeacherStatistics(): Promise<TeacherStats[]> {
  const [teachers, assignments, reserves] = await Promise.all([
    listTeachers(),
    listAssignments(),
    listReserves(),
  ]);

  const statsMap = new Map<number, TeacherStats>();
  for (const t of teachers) {
    statsMap.set(t.id, {
      teacher_id: t.id,
      civil_id: t.civil_id,
      name: t.name,
      subject: t.subject,
      nationality: t.nationality,
      proctor_count: 0,
      reserve_count: 0,
      halls_assigned: [],
      dates_assigned: [],
    });
  }

  for (const a of assignments) {
    for (const tid of [a.teacher1_id, a.teacher2_id]) {
      if (!tid) continue;
      const st = statsMap.get(tid);
      if (!st) continue;
      st.proctor_count += 1;
      if (a.hall_name) st.halls_assigned.push(a.hall_name);
      st.dates_assigned.push(a.exam_date);
    }
  }

  for (const r of reserves) {
    const st = statsMap.get(r.teacher_id);
    if (st) {
      st.reserve_count += 1;
    }
  }

  return Array.from(statsMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "ar")
  );
}
