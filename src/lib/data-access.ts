import { getDb, runInTransaction } from "./db";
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

export function listTeachers(): Teacher[] {
  const db = getDb();
  return db
    .prepare("SELECT id, civil_id, name, subject, nationality, created_at FROM teachers ORDER BY name ASC")
    .all() as unknown as Teacher[];
}

export function createOrUpdateTeacher(input: {
  id?: number;
  civil_id: string;
  name: string;
  subject: string;
  nationality: string;
}): Teacher {
  const db = getDb();
  const civilId = input.civil_id.trim();
  const name = input.name.trim();
  const subject = input.subject.trim();
  const nationality = input.nationality.trim();

  if (input.id) {
    db.prepare(
      "UPDATE teachers SET civil_id = ?, name = ?, subject = ?, nationality = ? WHERE id = ?"
    ).run(civilId, name, subject, nationality, input.id);
    return db
      .prepare("SELECT * FROM teachers WHERE id = ?")
      .get(input.id) as unknown as Teacher;
  }

  db.prepare(
    `INSERT INTO teachers (civil_id, name, subject, nationality)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(civil_id) DO UPDATE SET
       name = excluded.name,
       subject = excluded.subject,
       nationality = excluded.nationality`
  ).run(civilId, name, subject, nationality);

  return db
    .prepare("SELECT * FROM teachers WHERE civil_id = ?")
    .get(civilId) as unknown as Teacher;
}

export function bulkUpsertTeachers(
  rows: Array<{ civil_id: string; name: string; subject: string; nationality: string }>,
  replaceAll = false
): { insertedOrUpdated: number; skipped: number } {
  const db = getDb();
  let count = 0;
  let skipped = 0;

  runInTransaction(db, () => {
    if (replaceAll) {
      db.prepare("DELETE FROM teachers").run();
    }
    const stmt = db.prepare(
      `INSERT INTO teachers (civil_id, name, subject, nationality)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(civil_id) DO UPDATE SET
         name = excluded.name,
         subject = excluded.subject,
         nationality = excluded.nationality`
    );

    for (const r of rows) {
      const civilId = String(r.civil_id ?? "").trim();
      const name = String(r.name ?? "").trim();
      const subject = String(r.subject ?? "").trim();
      const nationality = String(r.nationality ?? "").trim();
      if (!civilId || !name || !subject || !nationality) {
        skipped++;
        continue;
      }
      stmt.run(civilId, name, subject, nationality);
      count++;
    }
  });

  return { insertedOrUpdated: count, skipped };
}

export function removeTeacher(id: number): void {
  const db = getDb();
  db.prepare("DELETE FROM teachers WHERE id = ?").run(id);
}

export function listHalls(): Hall[] {
  const db = getDb();
  return db
    .prepare("SELECT id, name, grade, capacity, notes, created_at FROM halls ORDER BY grade ASC, name ASC")
    .all() as unknown as Hall[];
}

export function createOrUpdateHall(input: {
  id?: number;
  name: string;
  grade: string;
  capacity?: number | null;
  notes?: string | null;
}): Hall {
  const db = getDb();
  const name = input.name.trim();
  const grade = input.grade.trim();
  const capacity = input.capacity ?? null;
  const notes = input.notes ? input.notes.trim() : null;

  if (input.id) {
    db.prepare(
      "UPDATE halls SET name = ?, grade = ?, capacity = ?, notes = ? WHERE id = ?"
    ).run(name, grade, capacity, notes, input.id);
    return db.prepare("SELECT * FROM halls WHERE id = ?").get(input.id) as unknown as Hall;
  }

  const res = db
    .prepare("INSERT INTO halls (name, grade, capacity, notes) VALUES (?, ?, ?, ?)")
    .run(name, grade, capacity, notes);
  return db
    .prepare("SELECT * FROM halls WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as unknown as Hall;
}

export function removeHall(id: number): void {
  const db = getDb();
  db.prepare("DELETE FROM halls WHERE id = ?").run(id);
}

export function listExams(): Exam[] {
  const db = getDb();
  return db
    .prepare(
      "SELECT id, exam_date, day_name, period, grade, subject, created_at FROM exams ORDER BY exam_date ASC, period ASC, grade ASC"
    )
    .all() as unknown as Exam[];
}

export function createOrUpdateExam(input: {
  id?: number;
  exam_date: string;
  day_name?: string;
  period: string;
  grade: string;
  subject: string;
}): Exam {
  const db = getDb();
  const examDate = input.exam_date.trim();
  const dayName = (input.day_name || getArabicDayName(examDate)).trim();
  const period = normalizePeriod(input.period);
  const grade = input.grade.trim();
  const subject = input.subject.trim();

  if (input.id) {
    db.prepare(
      "UPDATE exams SET exam_date = ?, day_name = ?, period = ?, grade = ?, subject = ? WHERE id = ?"
    ).run(examDate, dayName, period, grade, subject, input.id);
    return db.prepare("SELECT * FROM exams WHERE id = ?").get(input.id) as unknown as Exam;
  }

  db.prepare(
    `INSERT INTO exams (exam_date, day_name, period, grade, subject)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(exam_date, period, grade) DO UPDATE SET
       day_name = excluded.day_name,
       subject = excluded.subject`
  ).run(examDate, dayName, period, grade, subject);

  return db
    .prepare("SELECT * FROM exams WHERE exam_date = ? AND period = ? AND grade = ?")
    .get(examDate, period, grade) as unknown as Exam;
}

export function bulkUpsertExams(
  rows: Array<{
    exam_date: string;
    day_name?: string;
    period?: string;
    grade: string;
    subject: string;
  }>,
  replaceAll = false
): { insertedOrUpdated: number; skipped: number } {
  const db = getDb();
  let count = 0;
  let skipped = 0;

  runInTransaction(db, () => {
    if (replaceAll) {
      db.prepare("DELETE FROM exams").run();
    }
    const stmt = db.prepare(
      `INSERT INTO exams (exam_date, day_name, period, grade, subject)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(exam_date, period, grade) DO UPDATE SET
         day_name = excluded.day_name,
         subject = excluded.subject`
    );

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
      stmt.run(examDate, dayName, period, grade, subject);
      count++;
    }
  });

  return { insertedOrUpdated: count, skipped };
}

export function removeExam(id: number): void {
  const db = getDb();
  db.prepare("DELETE FROM exams WHERE id = ?").run(id);
}

export function listHallSchedules(): HallSchedule[] {
  const db = getDb();
  return db
    .prepare("SELECT id, hall_id, exam_date, period, is_active FROM hall_schedules")
    .all() as unknown as HallSchedule[];
}

export function upsertHallSchedulesBatch(
  items: Array<{ hall_id: number; exam_date: string; period: string; is_active: boolean }>
): void {
  const db = getDb();
  runInTransaction(db, () => {
    const stmt = db.prepare(
      `INSERT INTO hall_schedules (hall_id, exam_date, period, is_active)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(hall_id, exam_date, period) DO UPDATE SET
         is_active = excluded.is_active`
    );
    for (const item of items) {
      stmt.run(item.hall_id, item.exam_date, normalizePeriod(item.period), item.is_active ? 1 : 0);
    }
  });
}

export function listExclusions(): Exclusion[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT e.id, e.teacher_id, e.hall_id, e.reason,
              t.name AS teacher_name, t.civil_id AS teacher_civil_id, t.subject AS teacher_subject,
              h.name AS hall_name, h.grade AS hall_grade
       FROM exclusions e
       JOIN teachers t ON t.id = e.teacher_id
       JOIN halls h ON h.id = e.hall_id
       ORDER BY h.name ASC, t.name ASC`
    )
    .all() as unknown as Exclusion[];
}

export function addExclusionsBatch(
  teacherIds: number[],
  hallIds: number[],
  reason?: string
): number {
  const db = getDb();
  let added = 0;
  runInTransaction(db, () => {
    const stmt = db.prepare(
      `INSERT INTO exclusions (teacher_id, hall_id, reason)
       VALUES (?, ?, ?)
       ON CONFLICT(teacher_id, hall_id) DO UPDATE SET reason = excluded.reason`
    );
    for (const tid of teacherIds) {
      for (const hid of hallIds) {
        stmt.run(tid, hid, reason?.trim() || null);
        added++;
      }
    }
  });
  return added;
}

export function removeExclusion(id: number): void {
  const db = getDb();
  db.prepare("DELETE FROM exclusions WHERE id = ?").run(id);
}

export function listAssignments(): Assignment[] {
  const db = getDb();
  const rows = db
    .prepare(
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
    )
    .all() as unknown as Array<Omit<Assignment, "warnings"> & { warnings: string }>;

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

export function listReserves(): Reserve[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT r.*,
              t.name AS teacher_name, t.civil_id AS teacher_civil_id,
              t.subject AS teacher_subject, t.nationality AS teacher_nationality
       FROM reserves r
       JOIN teachers t ON t.id = r.teacher_id
       ORDER BY r.exam_date ASC, t.name ASC`
    )
    .all() as unknown as Reserve[];
}

export function executeAutoDistribution(targetDate?: string) {
  const db = getDb();
  const teachers = listTeachers();
  const halls = listHalls();
  const exams = listExams();
  const hallSchedules = listHallSchedules();
  const exclusions = listExclusions();
  const existingAssignments = targetDate ? listAssignments() : [];
  const existingReserves = targetDate ? listReserves() : [];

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

  runInTransaction(db, () => {
    if (targetDate) {
      db.prepare("DELETE FROM assignments WHERE exam_date = ?").run(targetDate);
      db.prepare("DELETE FROM reserves WHERE exam_date = ?").run(targetDate);
    } else {
      db.prepare("DELETE FROM assignments").run();
      db.prepare("DELETE FROM reserves").run();
    }

    const insertAssignment = db.prepare(
      `INSERT INTO assignments (
         exam_date, day_name, period, hall_id, subject,
         teacher1_id, teacher2_id, warnings, is_manual
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
    );

    for (const a of result.assignments) {
      insertAssignment.run(
        a.exam_date,
        a.day_name,
        a.period,
        a.hall_id,
        a.subject,
        a.teacher1_id,
        a.teacher2_id,
        JSON.stringify(a.warnings)
      );
    }

    const insertReserve = db.prepare(
      `INSERT INTO reserves (exam_date, day_name, teacher_id) VALUES (?, ?, ?)`
    );

    for (const r of result.reserves) {
      insertReserve.run(r.exam_date, r.day_name, r.teacher_id);
    }
  });

  return {
    ...result,
    assignments: listAssignments(),
    reserves: listReserves(),
  };
}

export function updateAssignmentManually(
  assignmentId: number,
  teacher1Id: number | null,
  teacher2Id: number | null
): { assignments: Assignment[]; reserves: Reserve[] } {
  const db = getDb();

  const current = db
    .prepare("SELECT * FROM assignments WHERE id = ?")
    .get(assignmentId) as unknown as Assignment | undefined;

  if (!current) {
    throw new Error("لم يتم العثور على سجل التوزيع المطلوب.");
  }

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE assignments
       SET teacher1_id = ?, teacher2_id = ?, is_manual = 1, updated_at = datetime('now')
       WHERE id = ?`
    ).run(teacher1Id, teacher2Id, assignmentId);

    // Recompute reserves for that exam_date
    const teachers = listTeachers();
    const dayAssignments = db
      .prepare("SELECT teacher1_id, teacher2_id FROM assignments WHERE exam_date = ?")
      .all(current.exam_date) as unknown as Array<{
      teacher1_id: number | null;
      teacher2_id: number | null;
    }>;

    const assignedToday = new Set<number>();
    for (const row of dayAssignments) {
      if (row.teacher1_id) assignedToday.add(row.teacher1_id);
      if (row.teacher2_id) assignedToday.add(row.teacher2_id);
    }

    db.prepare("DELETE FROM reserves WHERE exam_date = ?").run(current.exam_date);
    const insertRes = db.prepare(
      "INSERT INTO reserves (exam_date, day_name, teacher_id) VALUES (?, ?, ?)"
    );
    for (const t of teachers) {
      if (!assignedToday.has(t.id)) {
        insertRes.run(current.exam_date, current.day_name, t.id);
      }
    }

    // Recompute warnings across all assignments
    const allAssignments = listAssignments();
    const exclusions = listExclusions();
    const warningsMap = recomputeAllAssignmentWarnings(allAssignments, teachers, exclusions);
    const updateWarnStmt = db.prepare("UPDATE assignments SET warnings = ? WHERE id = ?");
    for (const [id, warns] of warningsMap.entries()) {
      updateWarnStmt.run(JSON.stringify(warns), id);
    }
  });

  return {
    assignments: listAssignments(),
    reserves: listReserves(),
  };
}

export function getTeacherStatistics(): TeacherStats[] {
  const teachers = listTeachers();
  const assignments = listAssignments();
  const reserves = listReserves();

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
