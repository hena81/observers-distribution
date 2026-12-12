/**
 * Arabic text normalization and helper utilities for accurate matching
 * of subjects, nationalities, dates, and Excel columns.
 */

export function normalizeArabicText(value: string | null | undefined): string {
  if (!value) return "";
  return String(value)
    .trim()
    // Remove diacritics (tashkeel) and tatweel
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    // Unify Alef forms
    .replace(/[أإآٱ]/g, "ا")
    // Unify Ya / Alef Maqsura
    .replace(/[ى]/g, "ي")
    // Unify Ta Marbuta -> Ha
    .replace(/[ة]/g, "ه")
    // Normalize whitespace
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Normalizes a school subject name by removing common definite articles ("ال")
 * at the start of words so "اللغة العربية" matches "لغة عربية" and "الرياضيات" matches "رياضيات".
 */
export function normalizeSubject(subject: string | null | undefined): string {
  const base = normalizeArabicText(subject);
  if (!base) return "";
  return base
    .split(" ")
    .map((word) => (word.length > 3 && word.startsWith("ال") ? word.slice(2) : word))
    .join(" ")
    .trim();
}

export function subjectsConflict(
  teacherSubject: string | null | undefined,
  examSubject: string | null | undefined
): boolean {
  const a = normalizeSubject(teacherSubject);
  const b = normalizeSubject(examSubject);
  if (!a || !b) return false;
  return a === b;
}

export function isKuwaitiNationality(nationality: string | null | undefined): boolean {
  const norm = normalizeArabicText(nationality);
  if (!norm) return false;
  return norm === "كويتي" || norm === "كويتيه" || norm.startsWith("كويتي");
}

const ARABIC_DAYS = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

export function getArabicDayName(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "";
  return ARABIC_DAYS[parsed.getDay()] ?? "";
}

/**
 * Normalizes Excel date inputs (Date object, Excel serial number, or YYYY-MM-DD / DD/MM/YYYY string)
 * to YYYY-MM-DD.
 */
export function normalizeExcelDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === "") return "";

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, "0");
    const d = String(raw.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  if (typeof raw === "number" && Number.isFinite(raw)) {
    // Excel serial date (epoch 1899-12-30)
    const utcDays = Math.floor(raw - 25569);
    const utcValue = utcDays * 86400 * 1000;
    const dateInfo = new Date(utcValue);
    if (!Number.isNaN(dateInfo.getTime())) {
      const y = dateInfo.getUTCFullYear();
      const m = String(dateInfo.getUTCMonth() + 1).padStart(2, "0");
      const d = String(dateInfo.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }

  const str = String(raw).trim();
  // Already YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  const fallback = new Date(str);
  if (!Number.isNaN(fallback.getTime())) {
    const y = fallback.getFullYear();
    const m = String(fallback.getMonth() + 1).padStart(2, "0");
    const d = String(fallback.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return str;
}

export function normalizePeriod(period: string | null | undefined): string {
  const p = String(period ?? "").trim();
  if (!p) return "الفترة الأولى";
  return p;
}
