import {
  getArabicDayName,
  isKuwaitiNationality,
  normalizeArabicText,
  subjectsConflict,
} from "./normalize";
import type {
  Assignment,
  AssignmentWarning,
  Exam,
  Exclusion,
  Hall,
  HallSchedule,
  Reserve,
  Teacher,
} from "./types";

export interface ActiveHallSlot {
  exam_date: string;
  day_name: string;
  period: string;
  hall: Hall;
  subject: string;
}

export interface DistributionInput {
  teachers: Teacher[];
  halls: Hall[];
  exams: Exam[];
  hallSchedules: HallSchedule[];
  exclusions: Exclusion[];
  /** Optional: only regenerate this specific exam_date while preserving prior days' history */
  targetDate?: string;
  /** Existing assignments (used when targetDate is provided to preserve history from other dates) */
  existingAssignments?: Assignment[];
  /** Existing reserves (used when targetDate is provided to preserve reserve counts) */
  existingReserves?: Reserve[];
}

export interface DistributionResult {
  assignments: Omit<Assignment, "id" | "updated_at">[];
  reserves: Omit<Reserve, "id">[];
  summary: {
    totalSlots: number;
    fullyAssignedSlots: number;
    shortageSlots: number;
    softWarningSlots: number;
    datesProcessed: string[];
  };
}

export function pairKey(t1Id: number, t2Id: number): string {
  return t1Id < t2Id ? `${t1Id}-${t2Id}` : `${t2Id}-${t1Id}`;
}

export function resolveActiveHallSlots(
  halls: Hall[],
  exams: Exam[],
  hallSchedules: HallSchedule[]
): ActiveHallSlot[] {
  const scheduleMap = new Map<string, boolean>();
  for (const hs of hallSchedules) {
    scheduleMap.set(`${hs.hall_id}|${hs.exam_date}|${hs.period}`, hs.is_active === 1);
  }

  const slots: ActiveHallSlot[] = [];

  // Group exams by (exam_date, period)
  const sortedExams = [...exams].sort((a, b) => {
    if (a.exam_date !== b.exam_date) return a.exam_date.localeCompare(b.exam_date);
    if (a.period !== b.period) return a.period.localeCompare(b.period, "ar");
    return a.grade.localeCompare(b.grade, "ar");
  });

  for (const exam of sortedExams) {
    const examGradeNorm = normalizeArabicText(exam.grade);
    const matchingHalls = halls
      .filter((h) => normalizeArabicText(h.grade) === examGradeNorm)
      .sort((a, b) => a.name.localeCompare(b.name, "ar", { numeric: true }));

    for (const hall of matchingHalls) {
      const key = `${hall.id}|${exam.exam_date}|${exam.period}`;
      // If schedule row exists, obey it; otherwise default to active when exam exists for hall's grade
      const isActive = scheduleMap.has(key) ? scheduleMap.get(key)! : true;
      if (!isActive) continue;

      slots.push({
        exam_date: exam.exam_date,
        day_name: exam.day_name || getArabicDayName(exam.exam_date),
        period: exam.period,
        hall,
        subject: exam.subject,
      });
    }
  }

  return slots;
}

export function buildWarningsForPair(
  t1: Teacher | null,
  t2: Teacher | null,
  slot: { exam_date: string; hall_id: number; subject: string },
  exclusionSet: Set<string>,
  priorHallsByTeacher: Map<number, Set<number>>,
  otherDatesByTeacher: Map<number, Set<string>>,
  priorPairCounts: Map<string, number>
): AssignmentWarning[] {
  const warnings: AssignmentWarning[] = [];

  if (!t1 || !t2) {
    warnings.push({
      code: "SHORTAGE",
      severity: "error",
      message:
        !t1 && !t2
          ? "لا يوجد معلمون متاحون لتعيينهم في هذه اللجنة (مطلوب معلمان)."
          : "تم تعيين معلم واحد فقط بسبب نقص المعلمين المتاحين (مطلوب معلمان).",
    });
  }

  if (t1 && t2 && t1.id === t2.id) {
    warnings.push({
      code: "SAME_TEACHER",
      severity: "error",
      message: "لا يمكن تعيين نفس المعلم مرتين في اللجنة نفسها.",
    });
  }

  const checkSingle = (t: Teacher, label: string) => {
    if (exclusionSet.has(`${t.id}|${slot.hall_id}`)) {
      warnings.push({
        code: "EXCLUDED",
        severity: "error",
        message: `المعلم (${t.name}) مستبعد من هذه اللجنة.`,
      });
    }
    if (subjectsConflict(t.subject, slot.subject)) {
      warnings.push({
        code: "SAME_SUBJECT",
        severity: "error",
        message: `المعلم (${t.name}) يدرس نفس مادة الاختبار (${slot.subject}) (${label}).`,
      });
    }
    if (priorHallsByTeacher.get(t.id)?.has(slot.hall_id)) {
      warnings.push({
        code: "SAME_HALL_REPEAT",
        severity: "error",
        message: `تم تكرار المعلم (${t.name}) في هذه اللجنة سابقاً.`,
      });
    }
    if (otherDatesByTeacher.get(t.id)?.has(slot.exam_date)) {
      warnings.push({
        code: "SAME_DATE_REPEAT",
        severity: "error",
        message: `المعلم (${t.name}) مكلّف بمراقبة أخرى في نفس التاريخ (${slot.exam_date}).`,
      });
    }
  };

  if (t1) checkSingle(t1, "المعلم الأول");
  if (t2 && (!t1 || t2.id !== t1.id)) checkSingle(t2, "المعلم الثاني");

  if (t1 && t2 && t1.id !== t2.id) {
    if (isKuwaitiNationality(t1.nationality) && isKuwaitiNationality(t2.nationality)) {
      warnings.push({
        code: "NATIONALITY_KUWAITI",
        severity: "warning",
        message: "يوجد معلمان بجنسية كويتي في نفس اللجنة (الشرط: معلم واحد كويتي كحد أقصى).",
      });
    }

    const pk = pairKey(t1.id, t2.id);
    if ((priorPairCounts.get(pk) ?? 0) > 0) {
      warnings.push({
        code: "PAIR_REPEATED",
        severity: "warning",
        message: `سبق أن عمل المعلمان (${t1.name} و ${t2.name}) معاً في لجنة سابقة.`,
      });
    }
  }

  return warnings;
}

export function generateDistribution(input: DistributionInput): DistributionResult {
  const {
    teachers,
    halls,
    exams,
    hallSchedules,
    exclusions,
    targetDate,
    existingAssignments = [],
    existingReserves = [],
  } = input;

  const teacherById = new Map<number, Teacher>();
  for (const t of teachers) teacherById.set(t.id, t);

  const exclusionSet = new Set<string>();
  for (const ex of exclusions) {
    exclusionSet.add(`${ex.teacher_id}|${ex.hall_id}`);
  }

  const proctorCount = new Map<number, number>();
  const reserveCount = new Map<number, number>();
  const usedHallsByTeacher = new Map<number, Set<number>>();
  const usedDatesByTeacher = new Map<number, Set<string>>();
  const pairCounts = new Map<string, number>();

  for (const t of teachers) {
    proctorCount.set(t.id, 0);
    reserveCount.set(t.id, 0);
    usedHallsByTeacher.set(t.id, new Set());
    usedDatesByTeacher.set(t.id, new Set());
  }

  // If regenerating a specific date, seed history from all OTHER dates
  if (targetDate) {
    for (const a of existingAssignments) {
      if (a.exam_date === targetDate) continue;
      const ids = [a.teacher1_id, a.teacher2_id].filter(
        (id): id is number => typeof id === "number"
      );
      for (const id of ids) {
        proctorCount.set(id, (proctorCount.get(id) ?? 0) + 1);
        if (!usedHallsByTeacher.has(id)) usedHallsByTeacher.set(id, new Set());
        usedHallsByTeacher.get(id)!.add(a.hall_id);
        if (!usedDatesByTeacher.has(id)) usedDatesByTeacher.set(id, new Set());
        usedDatesByTeacher.get(id)!.add(a.exam_date);
      }
      if (ids.length === 2 && ids[0] !== ids[1]) {
        const pk = pairKey(ids[0], ids[1]);
        pairCounts.set(pk, (pairCounts.get(pk) ?? 0) + 1);
      }
    }

    for (const r of existingReserves) {
      if (r.exam_date === targetDate) continue;
      reserveCount.set(r.teacher_id, (reserveCount.get(r.teacher_id) ?? 0) + 1);
    }
  }

  const allActiveSlots = resolveActiveHallSlots(halls, exams, hallSchedules);
  const slotsToProcess = targetDate
    ? allActiveSlots.filter((s) => s.exam_date === targetDate)
    : allActiveSlots;

  // Group slots by exam_date chronologically
  const slotsByDate = new Map<string, ActiveHallSlot[]>();
  for (const slot of slotsToProcess) {
    if (!slotsByDate.has(slot.exam_date)) {
      slotsByDate.set(slot.exam_date, []);
    }
    slotsByDate.get(slot.exam_date)!.push(slot);
  }

  const sortedDates = Array.from(slotsByDate.keys()).sort((a, b) => a.localeCompare(b));

  const generatedAssignments: Omit<Assignment, "id" | "updated_at">[] = [];
  const generatedReserves: Omit<Reserve, "id">[] = [];

  const isHardEligible = (teacher: Teacher, slot: ActiveHallSlot, usedToday: Set<number>) => {
    if (usedToday.has(teacher.id)) return false;
    if (exclusionSet.has(`${teacher.id}|${slot.hall.id}`)) return false;
    if (subjectsConflict(teacher.subject, slot.subject)) return false;
    if (usedHallsByTeacher.get(teacher.id)?.has(slot.hall.id)) return false;
    if (usedDatesByTeacher.get(teacher.id)?.has(slot.exam_date)) return false;
    return true;
  };

  // Used during swap repair (ignores usedToday because we check the swap explicitly)
  const isHardEligibleForHallStatic = (teacher: Teacher, slot: ActiveHallSlot) => {
    if (exclusionSet.has(`${teacher.id}|${slot.hall.id}`)) return false;
    if (subjectsConflict(teacher.subject, slot.subject)) return false;
    if (usedHallsByTeacher.get(teacher.id)?.has(slot.hall.id)) return false;
    if (usedDatesByTeacher.get(teacher.id)?.has(slot.exam_date)) return false;
    return true;
  };

  const scorePair = (t1: Teacher, t2: Teacher): number => {
    const bothKuwaiti =
      isKuwaitiNationality(t1.nationality) && isKuwaitiNationality(t2.nationality) ? 1 : 0;
    const repeatedPair = (pairCounts.get(pairKey(t1.id, t2.id)) ?? 0) > 0 ? 1 : 0;
    const c1 = proctorCount.get(t1.id) ?? 0;
    const c2 = proctorCount.get(t2.id) ?? 0;
    const maxLoad = Math.max(c1, c2);
    const sumLoad = c1 + c2;
    const rSum = (reserveCount.get(t1.id) ?? 0) + (reserveCount.get(t2.id) ?? 0);

    return (
      bothKuwaiti * 10_000_000 +
      repeatedPair * 100_000 +
      maxLoad * 1_000 +
      sumLoad * 50 +
      rSum
    );
  };

  for (const examDate of sortedDates) {
    const daySlots = slotsByDate.get(examDate)!;
    const dayName = daySlots[0]?.day_name || getArabicDayName(examDate);

    // Order slots by Most Restricted Variable (fewest eligible teachers first)
    const eligibleCountForSlot = (slot: ActiveHallSlot) =>
      teachers.filter((t) => isHardEligibleForHallStatic(t, slot)).length;

    const orderedSlots = [...daySlots].sort((a, b) => {
      const diff = eligibleCountForSlot(a) - eligibleCountForSlot(b);
      if (diff !== 0) return diff;
      if (a.period !== b.period) return a.period.localeCompare(b.period, "ar");
      return a.hall.name.localeCompare(b.hall.name, "ar", { numeric: true });
    });

    const usedToday = new Set<number>();

    interface DayAssignmentDraft {
      slot: ActiveHallSlot;
      t1: Teacher | null;
      t2: Teacher | null;
    }

    const drafts: DayAssignmentDraft[] = [];

    for (const slot of orderedSlots) {
      const candidates = teachers
        .filter((t) => isHardEligible(t, slot, usedToday))
        .sort((a, b) => {
          const loadDiff = (proctorCount.get(a.id) ?? 0) - (proctorCount.get(b.id) ?? 0);
          if (loadDiff !== 0) return loadDiff;
          const resDiff = (reserveCount.get(a.id) ?? 0) - (reserveCount.get(b.id) ?? 0);
          if (resDiff !== 0) return resDiff;
          return a.id - b.id;
        });

      if (candidates.length >= 2) {
        // Evaluate best pair among top candidates (cap to 40 lowest-load candidates for speed,
        // or all if <= 40 — guarantees fairness & optimal soft constraint satisfaction)
        const pool = candidates.slice(0, Math.min(candidates.length, 45));
        let bestT1 = pool[0];
        let bestT2 = pool[1];
        let bestScore = Infinity;

        for (let i = 0; i < pool.length; i++) {
          for (let j = i + 1; j < pool.length; j++) {
            const s = scorePair(pool[i], pool[j]);
            if (s < bestScore) {
              bestScore = s;
              bestT1 = pool[i];
              bestT2 = pool[j];
              if (s < 100_000 && (proctorCount.get(pool[i].id) ?? 0) === (proctorCount.get(pool[0].id) ?? 0)) {
                // Can still look for slightly lower load, loop is tiny (<= 990 pairs)
              }
            }
          }
        }

        usedToday.add(bestT1.id);
        usedToday.add(bestT2.id);
        drafts.push({ slot, t1: bestT1, t2: bestT2 });
      } else if (candidates.length === 1) {
        usedToday.add(candidates[0].id);
        drafts.push({ slot, t1: candidates[0], t2: null });
      } else {
        drafts.push({ slot, t1: null, t2: null });
      }
    }

    // Same-day swap/repair pass: resolve shortages or soft penalties by swapping
    // with another draft on the same day or pulling an unused eligible reserve
    const draftPenalty = (d: DayAssignmentDraft): number => {
      let p = 0;
      if (!d.t1) p += 1_000_000_000;
      if (!d.t2) p += 1_000_000_000;
      if (d.t1 && d.t2) {
        p += scorePair(d.t1, d.t2);
      } else if (d.t1) {
        p += (proctorCount.get(d.t1.id) ?? 0) * 1_000;
      }
      return p;
    };

    let improved = true;
    let guard = 0;
    while (improved && guard < 40) {
      improved = false;
      guard++;

      for (let i = 0; i < drafts.length; i++) {
        const dA = drafts[i];
        const currentPenaltyA = draftPenalty(dA);
        if (currentPenaltyA < 100_000) continue; // No shortage and no soft violation

        // Try pulling an unused teacher into missing slot first
        if (!dA.t1 || !dA.t2) {
          const unused = teachers.filter(
            (t) => !usedToday.has(t.id) && isHardEligibleForHallStatic(t, dA.slot)
          );
          if (unused.length > 0) {
            const pick = unused[0];
            if (!dA.t1) dA.t1 = pick;
            else dA.t2 = pick;
            usedToday.add(pick.id);
            improved = true;
            continue;
          }
        }

        // Try swapping one teacher in dA (or filling missing slot in dA) with a teacher in dB,
        // and optionally filling dB's vacated spot with an unused teacher
        for (let j = 0; j < drafts.length; j++) {
          if (i === j) continue;
          const dB = drafts[j];
          const beforeTotal = draftPenalty(dA) + draftPenalty(dB);

          const slotsA: Array<"t1" | "t2"> = ["t1", "t2"];
          const slotsB: Array<"t1" | "t2"> = ["t1", "t2"];

          let didSwap = false;
          for (const keyA of slotsA) {
            for (const keyB of slotsB) {
              const candA = dA[keyA];
              const candB = dB[keyB];
              if (!candB) continue; // need a teacher from B to move to A
              if (!isHardEligibleForHallStatic(candB, dA.slot)) continue;

              // Case 1: direct swap candA <-> candB
              if (candA && isHardEligibleForHallStatic(candA, dB.slot)) {
                dA[keyA] = candB;
                dB[keyB] = candA;
                const afterTotal = draftPenalty(dA) + draftPenalty(dB);
                if (afterTotal < beforeTotal) {
                  improved = true;
                  didSwap = true;
                  break;
                }
                // revert
                dA[keyA] = candA;
                dB[keyB] = candB;
              }

              // Case 2: dA has missing slot (!candA), move candB -> dA[keyA] and replace dB[keyB] with an unused teacher
              if (!candA) {
                const replacement = teachers.find(
                  (t) => !usedToday.has(t.id) && isHardEligibleForHallStatic(t, dB.slot)
                );
                if (replacement) {
                  dA[keyA] = candB;
                  dB[keyB] = replacement;
                  const afterTotal = draftPenalty(dA) + draftPenalty(dB);
                  if (afterTotal < beforeTotal) {
                    usedToday.add(replacement.id);
                    improved = true;
                    didSwap = true;
                    break;
                  }
                  dA[keyA] = null;
                  dB[keyB] = candB;
                }
              }
            }
            if (didSwap) break;
          }
          if (didSwap) break;
        }
      }
    }

    // Commit day's drafts into final assignments and update historical counters
    // Restore original chronological/hall order for output
    drafts.sort((a, b) => {
      if (a.slot.period !== b.slot.period)
        return a.slot.period.localeCompare(b.slot.period, "ar");
      return a.slot.hall.name.localeCompare(b.slot.hall.name, "ar", { numeric: true });
    });

    for (const d of drafts) {
      const warnings = buildWarningsForPair(
        d.t1,
        d.t2,
        {
          exam_date: d.slot.exam_date,
          hall_id: d.slot.hall.id,
          subject: d.slot.subject,
        },
        exclusionSet,
        usedHallsByTeacher,
        usedDatesByTeacher,
        pairCounts
      );

      // Update tracking maps AFTER generating warnings so prior history is evaluated cleanly
      const assignedIds = [d.t1?.id, d.t2?.id].filter(
        (id): id is number => typeof id === "number"
      );
      for (const id of assignedIds) {
        proctorCount.set(id, (proctorCount.get(id) ?? 0) + 1);
        usedHallsByTeacher.get(id)?.add(d.slot.hall.id);
        usedDatesByTeacher.get(id)?.add(d.slot.exam_date);
      }
      if (d.t1 && d.t2 && d.t1.id !== d.t2.id) {
        const pk = pairKey(d.t1.id, d.t2.id);
        pairCounts.set(pk, (pairCounts.get(pk) ?? 0) + 1);
      }

      generatedAssignments.push({
        exam_date: d.slot.exam_date,
        day_name: d.slot.day_name,
        period: d.slot.period,
        hall_id: d.slot.hall.id,
        hall_name: d.slot.hall.name,
        hall_grade: d.slot.hall.grade,
        subject: d.slot.subject,
        teacher1_id: d.t1?.id ?? null,
        teacher2_id: d.t2?.id ?? null,
        teacher1_name: d.t1?.name,
        teacher1_civil_id: d.t1?.civil_id,
        teacher1_subject: d.t1?.subject,
        teacher1_nationality: d.t1?.nationality,
        teacher2_name: d.t2?.name,
        teacher2_civil_id: d.t2?.civil_id,
        teacher2_subject: d.t2?.subject,
        teacher2_nationality: d.t2?.nationality,
        warnings,
        is_manual: 0,
      });
    }

    // All teachers NOT assigned on this exam_date become reserves for the day
    const dayReserves = teachers
      .filter((t) => !usedToday.has(t.id))
      .sort((a, b) => a.name.localeCompare(b.name, "ar"));

    for (const rTeacher of dayReserves) {
      reserveCount.set(rTeacher.id, (reserveCount.get(rTeacher.id) ?? 0) + 1);
      generatedReserves.push({
        exam_date: examDate,
        day_name: dayName,
        teacher_id: rTeacher.id,
        teacher_name: rTeacher.name,
        teacher_civil_id: rTeacher.civil_id,
        teacher_subject: rTeacher.subject,
        teacher_nationality: rTeacher.nationality,
      });
    }
  }

  let fullyAssignedSlots = 0;
  let shortageSlots = 0;
  let softWarningSlots = 0;
  for (const a of generatedAssignments) {
    if (a.teacher1_id && a.teacher2_id) fullyAssignedSlots++;
    if (a.warnings.some((w) => w.severity === "error")) shortageSlots++;
    else if (a.warnings.length > 0) softWarningSlots++;
  }

  return {
    assignments: generatedAssignments,
    reserves: generatedReserves,
    summary: {
      totalSlots: generatedAssignments.length,
      fullyAssignedSlots,
      shortageSlots,
      softWarningSlots,
      datesProcessed: sortedDates,
    },
  };
}

/**
 * Re-evaluates warnings for ALL assignments in the database (used after manual edits)
 * so every assignment reflects accurate live rule checks.
 */
export function recomputeAllAssignmentWarnings(
  assignments: Assignment[],
  teachers: Teacher[],
  exclusions: Exclusion[]
): Map<number, AssignmentWarning[]> {
  const teacherById = new Map<number, Teacher>();
  for (const t of teachers) teacherById.set(t.id, t);

  const exclusionSet = new Set<string>();
  for (const ex of exclusions) {
    exclusionSet.add(`${ex.teacher_id}|${ex.hall_id}`);
  }

  const result = new Map<number, AssignmentWarning[]>();

  // Precompute pair counts across all assignments
  const globalPairMap = new Map<string, number>();
  for (const a of assignments) {
    if (a.teacher1_id && a.teacher2_id && a.teacher1_id !== a.teacher2_id) {
      const pk = pairKey(a.teacher1_id, a.teacher2_id);
      globalPairMap.set(pk, (globalPairMap.get(pk) ?? 0) + 1);
    }
  }

  for (const current of assignments) {
    const otherHalls = new Map<number, Set<number>>();
    const otherDates = new Map<number, Set<string>>();

    for (const other of assignments) {
      if (other.id === current.id) continue;
      for (const tid of [other.teacher1_id, other.teacher2_id]) {
        if (!tid) continue;
        if (!otherHalls.has(tid)) otherHalls.set(tid, new Set());
        otherHalls.get(tid)!.add(other.hall_id);
        if (!otherDates.has(tid)) otherDates.set(tid, new Set());
        otherDates.get(tid)!.add(other.exam_date);
      }
    }

    const t1 = current.teacher1_id ? teacherById.get(current.teacher1_id) ?? null : null;
    const t2 = current.teacher2_id ? teacherById.get(current.teacher2_id) ?? null : null;

    // For pair repeat check on current, subtract 1 from globalPairMap if current forms that pair
    const adjustedPairs = new Map<string, number>();
    if (t1 && t2 && t1.id !== t2.id) {
      const pk = pairKey(t1.id, t2.id);
      const count = globalPairMap.get(pk) ?? 0;
      if (count > 1) adjustedPairs.set(pk, count - 1);
    }

    const warnings = buildWarningsForPair(
      t1,
      t2,
      {
        exam_date: current.exam_date,
        hall_id: current.hall_id,
        subject: current.subject,
      },
      exclusionSet,
      otherHalls,
      otherDates,
      adjustedPairs
    );

    result.set(current.id, warnings);
  }

  return result;
}
