import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateDistribution, pairKey } from "../src/lib/distribution-engine";
import { buildHallAssignmentExportRows } from "../src/lib/excel";
import { isKuwaitiNationality, subjectsConflict } from "../src/lib/normalize";
import {
  bulkUpsertExams,
  bulkUpsertTeachers,
  createOrUpdateHall,
  executeAutoDistribution,
  updateAssignmentManually,
} from "../src/lib/data-access";
import { resetDbForTests } from "../src/lib/db";
import type { Exam, Exclusion, Hall, HallSchedule, Teacher } from "../src/lib/types";

test("Arabic subject & nationality normalization", () => {
  assert.equal(subjectsConflict("الرياضيات", "رياضيات"), true);
  assert.equal(subjectsConflict("اللغة العربية", "لغة عربية"), true);
  assert.equal(subjectsConflict("التربية الإسلامية", "تربيه اسلاميه"), true);
  assert.equal(subjectsConflict("الفيزياء", "الكيمياء"), false);

  assert.equal(isKuwaitiNationality("كويتي"), true);
  assert.equal(isKuwaitiNationality("كويتية"), true);
  assert.equal(isKuwaitiNationality("مصري"), false);
});

test("Distribution engine enforces all 8 rules across multi-day & multi-period schedule", () => {
  const teachers: Teacher[] = [
    { id: 1, civil_id: "101", name: "معلم 1", subject: "الرياضيات", nationality: "كويتي" },
    { id: 2, civil_id: "102", name: "معلم 2", subject: "اللغة العربية", nationality: "كويتي" },
    { id: 3, civil_id: "103", name: "معلم 3", subject: "الفيزياء", nationality: "كويتي" },
    { id: 4, civil_id: "104", name: "معلم 4", subject: "الكيمياء", nationality: "كويتي" },
    { id: 5, civil_id: "105", name: "معلم 5", subject: "الرياضيات", nationality: "مصري" },
    { id: 6, civil_id: "106", name: "معلم 6", subject: "اللغة العربية", nationality: "مصري" },
    { id: 7, civil_id: "107", name: "معلم 7", subject: "الفيزياء", nationality: "أردني" },
    { id: 8, civil_id: "108", name: "معلم 8", subject: "الأحياء", nationality: "سوري" },
    { id: 9, civil_id: "109", name: "معلم 9", subject: "الاجتماعيات", nationality: "مصري" },
    { id: 10, civil_id: "110", name: "معلم 10", subject: "اللغة الإنجليزية", nationality: "مصري" },
  ];

  const halls: Hall[] = [
    { id: 1, name: "لجنة 1", grade: "العاشر", capacity: 25, notes: null },
    { id: 2, name: "لجنة 2", grade: "الحادي عشر", capacity: 25, notes: null },
    { id: 3, name: "لجنة 3", grade: "الثاني عشر", capacity: 25, notes: null },
  ];

  const exams: Exam[] = [
    // Day 1 has Period 1 & Period 2 on the same date!
    { id: 1, exam_date: "2026-12-13", day_name: "الأحد", period: "الفترة الأولى", grade: "العاشر", subject: "الرياضيات" },
    { id: 2, exam_date: "2026-12-13", day_name: "الأحد", period: "الفترة الثانية", grade: "الحادي عشر", subject: "اللغة العربية" },
    // Day 2
    { id: 3, exam_date: "2026-12-14", day_name: "الاثنين", period: "الفترة الأولى", grade: "العاشر", subject: "الفيزياء" },
    { id: 4, exam_date: "2026-12-14", day_name: "الاثنين", period: "الفترة الأولى", grade: "الثاني عشر", subject: "الكيمياء" },
    // Day 3
    { id: 5, exam_date: "2026-12-15", day_name: "الثلاثاء", period: "الفترة الأولى", grade: "الحادي عشر", subject: "اللغة الإنجليزية" },
    { id: 6, exam_date: "2026-12-15", day_name: "الثلاثاء", period: "الفترة الأولى", grade: "الثاني عشر", subject: "الرياضيات" },
  ];

  const hallSchedules: HallSchedule[] = []; // All matching halls active
  const exclusions: Exclusion[] = [
    { id: 1, teacher_id: 5, hall_id: 1, reason: "استبعاد اختباري" },
    { id: 2, teacher_id: 2, hall_id: 3, reason: "استبعاد اختباري" },
  ];

  const res = generateDistribution({
    teachers,
    halls,
    exams,
    hallSchedules,
    exclusions,
  });

  assert.equal(res.assignments.length, 6);

  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const teacherHalls = new Map<number, Set<number>>();
  const teacherDates = new Map<number, Set<string>>();
  const seenPairs = new Set<string>();
  const proctorCounts = new Map<number, number>();

  for (const a of res.assignments) {
    // Rule 7: exactly 2 teachers
    assert.ok(a.teacher1_id && a.teacher2_id, `Missing teacher in hall ${a.hall_name} on ${a.exam_date}`);
    assert.notEqual(a.teacher1_id, a.teacher2_id);

    const t1 = teacherById.get(a.teacher1_id)!;
    const t2 = teacherById.get(a.teacher2_id)!;

    // Rule 1: Exclusions respected
    for (const ex of exclusions) {
      if (ex.hall_id === a.hall_id) {
        assert.notEqual(t1.id, ex.teacher_id);
        assert.notEqual(t2.id, ex.teacher_id);
      }
    }

    // Rule 2: Subject conflict respected
    assert.equal(subjectsConflict(t1.subject, a.subject), false);
    assert.equal(subjectsConflict(t2.subject, a.subject), false);

    // Rule 3: No repeat in same hall or same date/day
    for (const t of [t1, t2]) {
      if (!teacherHalls.has(t.id)) teacherHalls.set(t.id, new Set());
      assert.equal(teacherHalls.get(t.id)!.has(a.hall_id), false, `Teacher ${t.id} repeated in hall ${a.hall_id}`);
      teacherHalls.get(t.id)!.add(a.hall_id);

      if (!teacherDates.has(t.id)) teacherDates.set(t.id, new Set());
      assert.equal(teacherDates.get(t.id)!.has(a.exam_date), false, `Teacher ${t.id} repeated on date ${a.exam_date}`);
      teacherDates.get(t.id)!.add(a.exam_date);

      proctorCounts.set(t.id, (proctorCounts.get(t.id) ?? 0) + 1);
    }

    // Rule 4: No repeated pair
    const pk = pairKey(t1.id, t2.id);
    assert.equal(seenPairs.has(pk), false, `Pair ${pk} repeated`);
    seenPairs.add(pk);

    // Rule 5: Max 1 Kuwaiti per hall
    const kuwaitiCount =
      (isKuwaitiNationality(t1.nationality) ? 1 : 0) +
      (isKuwaitiNationality(t2.nationality) ? 1 : 0);
    assert.ok(kuwaitiCount <= 1, `Two Kuwaitis assigned together in hall ${a.hall_id} on ${a.exam_date}`);
    assert.equal(a.warnings.length, 0);
  }

  // Rule 6: Fairness check (12 slots / 10 teachers => min 1, max 2)
  const counts = teachers.map((t) => proctorCounts.get(t.id) ?? 0);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `Unfair workload: ${counts}`);

  // Rule 8: Reserves check (for each date, assigned + reserves = all 10 teachers, disjoint)
  for (const date of ["2026-12-13", "2026-12-14", "2026-12-15"]) {
    const dayAssigned = new Set<number>();
    for (const a of res.assignments.filter((x) => x.exam_date === date)) {
      if (a.teacher1_id) dayAssigned.add(a.teacher1_id);
      if (a.teacher2_id) dayAssigned.add(a.teacher2_id);
    }
    const dayReserves = new Set(
      res.reserves.filter((r) => r.exam_date === date).map((r) => r.teacher_id)
    );
    assert.equal(dayAssigned.size + dayReserves.size, teachers.length);
    for (const rId of dayReserves) {
      assert.equal(dayAssigned.has(rId), false);
    }
  }
});

test("Soft constraint warning emitted when shortage forces 2 Kuwaitis", () => {
  const teachers: Teacher[] = [
    { id: 1, civil_id: "1", name: "كويتي 1", subject: "الكيمياء", nationality: "كويتي" },
    { id: 2, civil_id: "2", name: "كويتي 2", subject: "الفيزياء", nationality: "كويتي" },
  ];
  const halls: Hall[] = [{ id: 1, name: "لجنة 1", grade: "العاشر", capacity: 20, notes: null }];
  const exams: Exam[] = [
    { id: 1, exam_date: "2026-12-13", day_name: "الأحد", period: "الفترة الأولى", grade: "العاشر", subject: "الرياضيات" },
  ];

  const res = generateDistribution({
    teachers,
    halls,
    exams,
    hallSchedules: [],
    exclusions: [],
  });

  assert.equal(res.assignments.length, 1);
  assert.equal(res.assignments[0].warnings.some((w) => w.code === "NATIONALITY_KUWAITI"), true);
});

test("SQLite integration: auto distribution and manual edit update reserves and warnings", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "proctor-test-"));
  const dbPath = path.join(tmpDir, "test.db");
  process.env.PROCTOR_DB_PATH = dbPath;
  resetDbForTests();

  try {
    const tRes = await bulkUpsertTeachers([
      { civil_id: "1001", name: "أحمد", subject: "الرياضيات", nationality: "كويتي" },
      { civil_id: "1002", name: "محمود", subject: "الفيزياء", nationality: "مصري" },
      { civil_id: "1003", name: "خالد", subject: "الكيمياء", nationality: "كويتي" },
    ]);
    assert.equal(tRes.insertedOrUpdated, 3);

    await createOrUpdateHall({ name: "لجنة 1", grade: "العاشر" });
    await bulkUpsertExams([
      { exam_date: "2026-12-13", period: "الفترة الأولى", grade: "العاشر", subject: "اللغة العربية" },
    ]);

    const auto = await executeAutoDistribution();
    assert.equal(auto.assignments.length, 1);
    assert.equal(auto.reserves.length, 1);
    assert.equal(auto.assignments[0].warnings.length, 0);

    // Manually replace teacher2 with the reserve teacher (both Kuwaitis -> should trigger warning & swap reserve)
    const assignment = auto.assignments[0];
    const reserveTeacherId = auto.reserves[0].teacher_id;
    const oldTeacher2Id = assignment.teacher2_id!;

    const manual = await updateAssignmentManually(assignment.id, assignment.teacher1_id, reserveTeacherId);
    assert.equal(manual.reserves.length, 1);
    assert.equal(manual.reserves[0].teacher_id, oldTeacher2Id);
    assert.equal(
      manual.assignments[0].warnings.some((w) => w.code === "NATIONALITY_KUWAITI"),
      true
    );
  } finally {
    resetDbForTests();
    delete process.env.PROCTOR_DB_PATH;
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      // Windows may keep SQLite WAL handle briefly after close
    }
  }
});

test("Excel export puts second teacher on a separate row", () => {
  const rows = buildHallAssignmentExportRows([
    {
      id: 1,
      exam_date: "2026-12-13",
      day_name: "الأحد",
      period: "الفترة الأولى",
      hall_id: 1,
      hall_name: "لجنة 1",
      hall_grade: "العاشر",
      subject: "الرياضيات",
      teacher1_id: 10,
      teacher2_id: 20,
      teacher1_name: "أحمد",
      teacher1_civil_id: "111",
      teacher1_subject: "الفيزياء",
      teacher1_nationality: "كويتي",
      teacher2_name: "محمود",
      teacher2_civil_id: "222",
      teacher2_subject: "الكيمياء",
      teacher2_nationality: "مصري",
      warnings: [],
      is_manual: 0,
    },
  ]);

  assert.equal(rows.length, 2);
  assert.equal(rows[0]["اللجنة"], "لجنة 1");
  assert.equal(rows[0]["الدور"], "المراقب الأول");
  assert.equal(rows[0]["اسم المعلم"], "أحمد");
  assert.equal(rows[1]["اللجنة"], "لجنة 1");
  assert.equal(rows[1]["الدور"], "المراقب الثاني");
  assert.equal(rows[1]["اسم المعلم"], "محمود");
});
