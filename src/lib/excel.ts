import * as XLSX from "xlsx";
import { getArabicDayName, normalizeArabicText, normalizeExcelDate, normalizePeriod } from "./normalize";
import type { Assignment, Reserve, TeacherStats } from "./types";

export interface ParsedTeacherRow {
  civil_id: string;
  name: string;
  subject: string;
  nationality: string;
}

export interface ParsedExamRow {
  exam_date: string;
  day_name: string;
  period: string;
  grade: string;
  subject: string;
}

function findColumnValue(row: Record<string, unknown>, aliases: string[]): unknown {
  const normalizedAliases = aliases.map((a) => normalizeArabicText(a));
  for (const [key, value] of Object.entries(row)) {
    const normKey = normalizeArabicText(key);
    if (normalizedAliases.some((alias) => normKey === alias || normKey.includes(alias))) {
      return value;
    }
  }
  return undefined;
}

export async function parseTeachersExcel(file: File): Promise<ParsedTeacherRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "" });

  const parsed: ParsedTeacherRow[] = [];
  for (const row of rawRows) {
    const civilIdRaw = findColumnValue(row, ["الرقم المدني", "المدني", "رقم مدني", "civil_id", "civil id", "id"]);
    const nameRaw = findColumnValue(row, ["الاسم", "اسم المعلم", "المعلم", "name"]);
    const subjectRaw = findColumnValue(row, ["المادة", "التخصص", "مادة", "subject"]);
    const nationalityRaw = findColumnValue(row, ["الجنسية", "جنسية", "nationality"]);

    const civil_id = String(civilIdRaw ?? "").trim();
    const name = String(nameRaw ?? "").trim();
    const subject = String(subjectRaw ?? "").trim();
    const nationality = String(nationalityRaw ?? "").trim();

    if (!civil_id && !name) continue;
    parsed.push({ civil_id, name, subject, nationality });
  }

  return parsed;
}

export async function parseExamsExcel(file: File): Promise<ParsedExamRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "" });

  const parsed: ParsedExamRow[] = [];
  for (const row of rawRows) {
    const dateRaw = findColumnValue(row, ["التاريخ", "تاريخ الاختبار", "date", "exam_date"]);
    const dayRaw = findColumnValue(row, ["اليوم", "day", "day_name"]);
    const periodRaw = findColumnValue(row, ["الفترة", "فترة", "period"]);
    const gradeRaw = findColumnValue(row, ["الصف", "المرحلة", "صف", "grade"]);
    const subjectRaw = findColumnValue(row, ["المادة", "مادة الاختبار", "subject"]);

    const exam_date = normalizeExcelDate(dateRaw);
    const grade = String(gradeRaw ?? "").trim();
    const subject = String(subjectRaw ?? "").trim();
    if (!exam_date && !grade && !subject) continue;

    const day_name = String(dayRaw ?? "").trim() || getArabicDayName(exam_date);
    const period = normalizePeriod(String(periodRaw ?? ""));

    parsed.push({ exam_date, day_name, period, grade, subject });
  }

  return parsed;
}

export function downloadTeachersTemplate(): void {
  const sample = [
    {
      "الرقم المدني": "285010101001",
      الاسم: "أحمد محمد العتيبي",
      المادة: "الرياضيات",
      الجنسية: "كويتي",
    },
    {
      "الرقم المدني": "287030301003",
      الاسم: "محمود السيد حسن",
      المادة: "الفيزياء",
      الجنسية: "مصري",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  ws["!cols"] = [{ wch: 18 }, { wch: 28 }, { wch: 20 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "المعلمون");
  XLSX.writeFile(wb, "نموذج_بيانات_المعلمين.xlsx");
}

export function downloadExamsTemplate(): void {
  const sample = [
    {
      التاريخ: "2026-12-13",
      اليوم: "الأحد",
      الفترة: "الفترة الأولى",
      الصف: "العاشر",
      المادة: "الرياضيات",
    },
    {
      التاريخ: "2026-12-13",
      اليوم: "الأحد",
      الفترة: "الفترة الأولى",
      الصف: "الحادي عشر",
      المادة: "اللغة العربية",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  ws["!cols"] = [{ wch: 15 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 22 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "جدول_الاختبارات");
  XLSX.writeFile(wb, "نموذج_جدول_الاختبارات.xlsx");
}

export function buildHallAssignmentExportRows(assignments: Assignment[]) {
  const rows: Array<Record<string, string>> = [];

  for (const a of assignments) {
    const warningsText =
      a.warnings.map((w) => w.message).join(" | ") || "مطابق للشروط";
    const base = {
      التاريخ: a.exam_date,
      اليوم: a.day_name,
      الفترة: a.period,
      اللجنة: a.hall_name ?? "",
      الصف: a.hall_grade ?? "",
      المادة: a.subject,
    };

    const proctors = [
      {
        role: "المراقب الأول",
        civilId: a.teacher1_civil_id ?? "",
        name: a.teacher1_name ?? "— غير معين —",
        subject: a.teacher1_subject ?? "",
        nationality: a.teacher1_nationality ?? "",
      },
      {
        role: "المراقب الثاني",
        civilId: a.teacher2_civil_id ?? "",
        name: a.teacher2_name ?? "— غير معين —",
        subject: a.teacher2_subject ?? "",
        nationality: a.teacher2_nationality ?? "",
      },
    ];

    for (const p of proctors) {
      rows.push({
        ...base,
        الدور: p.role,
        "الرقم المدني": p.civilId,
        "اسم المعلم": p.name,
        التخصص: p.subject,
        الجنسية: p.nationality,
        التنبيهات: warningsText,
      });
    }
  }

  return rows;
}

export function exportDistributionToExcel(
  assignments: Assignment[],
  reserves: Reserve[],
  stats: TeacherStats[]
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Hall Assignments (one row per proctor so teacher 2 is on a new row)
  const assignmentRows = buildHallAssignmentExportRows(assignments);
  const ws1 = XLSX.utils.json_to_sheet(assignmentRows);
  ws1["!cols"] = [
    { wch: 13 },
    { wch: 11 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 18 },
    { wch: 14 },
    { wch: 16 },
    { wch: 24 },
    { wch: 16 },
    { wch: 12 },
    { wch: 35 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, "توزيع اللجان");

  // Sheet 2: Daily Reserves
  const reserveRows = reserves.map((r) => ({
    التاريخ: r.exam_date,
    اليوم: r.day_name,
    "الرقم المدني": r.teacher_civil_id ?? "",
    "اسم المعلم الاحتياطي": r.teacher_name ?? "",
    المادة: r.teacher_subject ?? "",
    الجنسية: r.teacher_nationality ?? "",
  }));
  const ws2 = XLSX.utils.json_to_sheet(reserveRows);
  ws2["!cols"] = [{ wch: 13 }, { wch: 12 }, { wch: 16 }, { wch: 26 }, { wch: 18 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws2, "الاحتياط اليومي");

  // Sheet 3: Per-teacher Individual Schedule
  const teacherScheduleRows: Array<Record<string, string | number>> = [];
  for (const st of stats) {
    const teacherAssignments = assignments.filter(
      (a) => a.teacher1_id === st.teacher_id || a.teacher2_id === st.teacher_id
    );
    const teacherReserves = reserves.filter((r) => r.teacher_id === st.teacher_id);

    const entries = [
      ...teacherAssignments.map((a) => ({
        date: a.exam_date,
        day: a.day_name,
        period: a.period,
        role: "مراقبة",
        hall: a.hall_name ?? "",
        grade: a.hall_grade ?? "",
        subject: a.subject,
      })),
      ...teacherReserves.map((r) => ({
        date: r.exam_date,
        day: r.day_name,
        period: "كامل اليوم",
        role: "احتياط",
        hall: "—",
        grade: "—",
        subject: "—",
      })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    for (const e of entries) {
      teacherScheduleRows.push({
        "الرقم المدني": st.civil_id,
        "اسم المعلم": st.name,
        التخصص: st.subject,
        التاريخ: e.date,
        اليوم: e.day,
        التكليف: e.role,
        الفترة: e.period,
        اللجنة: e.hall,
        الصف: e.grade,
        "مادة الاختبار": e.subject,
      });
    }
  }
  const ws3 = XLSX.utils.json_to_sheet(teacherScheduleRows);
  ws3["!cols"] = [
    { wch: 16 },
    { wch: 24 },
    { wch: 16 },
    { wch: 13 },
    { wch: 11 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws3, "جدول كل معلم");

  // Sheet 4: Fairness Statistics
  const statRows = stats.map((st) => ({
    "الرقم المدني": st.civil_id,
    "اسم المعلم": st.name,
    المادة: st.subject,
    الجنسية: st.nationality,
    "عدد مرات المراقبة": st.proctor_count,
    "عدد مرات الاحتياط": st.reserve_count,
    "اللجان المسندة": st.halls_assigned.join("، "),
  }));
  const ws4 = XLSX.utils.json_to_sheet(statRows);
  ws4["!cols"] = [
    { wch: 16 },
    { wch: 26 },
    { wch: 18 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, ws4, "إحصائيات العدالة");

  XLSX.writeFile(wb, `توزيع_لجان_الاختبارات_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
