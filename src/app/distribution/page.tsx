"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Shuffle,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  UserCheck,
  FileSpreadsheet,
  X,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { buildWarningsForPair, pairKey } from "@/lib/distribution-engine";
import { exportDistributionToExcel } from "@/lib/excel";
import type {
  Assignment,
  AssignmentWarning,
  Exclusion,
  Reserve,
  Teacher,
  TeacherStats,
} from "@/lib/types";

export default function DistributionPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [reserves, setReserves] = useState<Reserve[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [exclusions, setExclusions] = useState<Exclusion[]>([]);
  const [stats, setStats] = useState<TeacherStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>("ALL");
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [editT1, setEditT1] = useState<string>("");
  const [editT2, setEditT2] = useState<string>("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/distribution");
      const json = await res.json();
      setAssignments(json.assignments ?? []);
      setReserves(json.reserves ?? []);
      setTeachers(json.teachers ?? []);
      setExclusions(json.exclusions ?? []);
      setStats(json.stats ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const dates = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of assignments) {
      map.set(a.exam_date, a.day_name);
    }
    return Array.from(map.entries())
      .map(([date, day]) => ({ date, day }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [assignments]);

  const handleRunAuto = async (targetDate?: string) => {
    setRunning(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/distribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetDate }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "تعذر تشغيل التوزيع" });
      } else {
        setAssignments(json.assignments ?? []);
        setReserves(json.reserves ?? []);
        setStats(json.stats ?? []);
        if (json.teachers) setTeachers(json.teachers);
        if (json.exclusions) setExclusions(json.exclusions);
        const s = json.summary;
        setFeedback({
          type: "ok",
          text:
            s.totalSlots === 0
              ? "لا توجد لجان مفعّلة مطابقة لجدول الاختبارات. يرجى مراجعة القاعات وجدول الاختبارات."
              : `تم إتمام التوزيع لعدد ${s.totalSlots} لجنة (${s.fullyAssignedSlots} مكتملة، ${s.softWarningSlots} تنبيه أولوية، ${s.shortageSlots} نقص).`,
        });
      }
    } finally {
      setRunning(false);
    }
  };

  const handleClearAll = async () => {
    if (!confirm("هل أنت متأكد من حذف جميع التوزيعات وقوائم الاحتياط؟")) return;
    setRunning(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/distribution?all=true", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "تعذر حذف التوزيعات" });
      } else {
        setAssignments(json.assignments ?? []);
        setReserves(json.reserves ?? []);
        setStats(json.stats ?? []);
        setSelectedDate("ALL");
        setFeedback({ type: "ok", text: "تم حذف جميع التوزيعات وقوائم الاحتياط بنجاح." });
      }
    } finally {
      setRunning(false);
    }
  };

  const openEditModal = (a: Assignment) => {
    setEditingAssignment(a);
    setEditT1(a.teacher1_id ? String(a.teacher1_id) : "");
    setEditT2(a.teacher2_id ? String(a.teacher2_id) : "");
  };

  // Compute context maps for live manual edit validation
  const editValidation = useMemo(() => {
    if (!editingAssignment) return null;

    const exclusionSet = new Set(exclusions.map((e) => `${e.teacher_id}|${e.hall_id}`));
    const otherHalls = new Map<number, Set<number>>();
    const otherDates = new Map<number, Set<string>>();
    const priorPairs = new Map<string, number>();

    for (const a of assignments) {
      if (a.id === editingAssignment.id) continue;
      for (const tid of [a.teacher1_id, a.teacher2_id]) {
        if (!tid) continue;
        if (!otherHalls.has(tid)) otherHalls.set(tid, new Set());
        otherHalls.get(tid)!.add(a.hall_id);
        if (!otherDates.has(tid)) otherDates.set(tid, new Set());
        otherDates.get(tid)!.add(a.exam_date);
      }
      if (a.teacher1_id && a.teacher2_id && a.teacher1_id !== a.teacher2_id) {
        const pk = pairKey(a.teacher1_id, a.teacher2_id);
        priorPairs.set(pk, (priorPairs.get(pk) ?? 0) + 1);
      }
    }

    const teacherById = new Map(teachers.map((t) => [t.id, t]));
    const t1 = editT1 ? teacherById.get(Number(editT1)) ?? null : null;
    const t2 = editT2 ? teacherById.get(Number(editT2)) ?? null : null;

    const liveWarnings: AssignmentWarning[] = buildWarningsForPair(
      t1,
      t2,
      {
        exam_date: editingAssignment.exam_date,
        hall_id: editingAssignment.hall_id,
        subject: editingAssignment.subject,
      },
      exclusionSet,
      otherHalls,
      otherDates,
      priorPairs
    );

    const proctorCountMap = new Map(stats.map((s) => [s.teacher_id, s.proctor_count]));

    const evaluateCandidate = (t: Teacher, partner: Teacher | null) => {
      const warns = buildWarningsForPair(
        t,
        partner && partner.id !== t.id ? partner : null,
        {
          exam_date: editingAssignment.exam_date,
          hall_id: editingAssignment.hall_id,
          subject: editingAssignment.subject,
        },
        exclusionSet,
        otherHalls,
        otherDates,
        priorPairs
      ).filter((w) => w.code !== "SHORTAGE");

      const hasHard = warns.some((w) => w.severity === "error");
      const hasSoft = warns.some((w) => w.severity === "warning");
      const status: "clean" | "soft" | "hard" = hasHard ? "hard" : hasSoft ? "soft" : "clean";
      return {
        teacher: t,
        proctorCount: proctorCountMap.get(t.id) ?? 0,
        status,
        reasons: warns.map((w) => w.message),
      };
    };

    return { liveWarnings, evaluateCandidate, t1, t2 };
  }, [editingAssignment, editT1, editT2, assignments, teachers, exclusions, stats]);

  const handleSaveManual = async () => {
    if (!editingAssignment) return;
    setSavingEdit(true);
    try {
      const res = await fetch("/api/distribution", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentId: editingAssignment.id,
          teacher1Id: editT1 ? Number(editT1) : null,
          teacher2Id: editT2 ? Number(editT2) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "تعذر حفظ التعديل" });
      } else {
        setAssignments(json.assignments ?? []);
        setReserves(json.reserves ?? []);
        setStats(json.stats ?? []);
        setEditingAssignment(null);
        setFeedback({
          type: "ok",
          text: "تم تحديث التوزيع يدوياً وإعادة تحديث قائمة الاحتياط والتنبيهات بنجاح.",
        });
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const visibleDates =
    selectedDate === "ALL" ? dates : dates.filter((d) => d.date === selectedDate);

  const totalWarnings = assignments.filter((a) => a.warnings.length > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Shuffle className="w-6 h-6 text-[#0f4c81]" />
            التوزيع التلقائي والاحتياط
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            شغّل التوزيع التلقائي لتوزيع معلمين اثنين لكل لجنة وحساب الاحتياط اليومي مع إمكانية التعديل اليدوي.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(assignments.length > 0 || reserves.length > 0) && (
            <button
              onClick={handleClearAll}
              disabled={running}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              حذف الكل
            </button>
          )}
          {assignments.length > 0 && (
            <button
              onClick={() => exportDistributionToExcel(assignments, reserves, stats)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4" />
              تصدير Excel الشامل
            </button>
          )}
          <button
            onClick={() => handleRunAuto()}
            disabled={running}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${running ? "animate-spin" : ""}`} />
            {running ? "جاري التوزيع..." : "تشغيل التوزيع التلقائي"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filter bar */}
      {dates.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedDate("ALL")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                selectedDate === "ALL"
                  ? "bg-[#0f4c81] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              جميع الأيام ({dates.length})
            </button>
            {dates.map((d) => (
              <button
                key={d.date}
                onClick={() => setSelectedDate(d.date)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  selectedDate === d.date
                    ? "bg-[#0f4c81] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {d.day} ({d.date})
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="text-slate-600">إجمالي اللجان: {assignments.length}</span>
            <span
              className={`px-2.5 py-1 rounded-full ${
                totalWarnings > 0
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {totalWarnings > 0 ? `${totalWarnings} تنبيهات` : "جميع اللجان مطابقة"}
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-500">
          جاري التحميل...
        </div>
      ) : assignments.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-3">
          <Shuffle className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-bold text-slate-800">لم يتم توليد توزيع بعد</p>
          <p className="text-sm text-slate-500">
            تأكد من إضافة المعلمين، القاعات، وجدول الاختبارات ثم اضغط على زر «تشغيل التوزيع التلقائي».
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleDates.map(({ date, day }) => {
            const dayAssignments = assignments.filter((a) => a.exam_date === date);
            const dayReserves = reserves.filter((r) => r.exam_date === date);

            return (
              <div
                key={date}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
              >
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <h2 className="font-bold text-lg text-slate-900">
                      {day} — {date}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold">
                      {dayAssignments.length} لجنة
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-xs font-semibold">
                      {dayReserves.length} احتياط
                    </span>
                  </div>

                  <button
                    onClick={() => handleRunAuto(date)}
                    disabled={running}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    إعادة توزيع هذا اليوم
                  </button>
                </div>

                {/* Halls table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-right">
                    <thead className="bg-slate-50/70 text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="p-3">الفترة</th>
                        <th className="p-3">اللجنة</th>
                        <th className="p-3">الصف</th>
                        <th className="p-3">المادة</th>
                        <th className="p-3">المراقب الأول</th>
                        <th className="p-3">المراقب الثاني</th>
                        <th className="p-3">حالة الشروط</th>
                        <th className="p-3 text-center">تعديل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dayAssignments.map((a) => {
                        const hasError = a.warnings.some((w) => w.severity === "error");
                        const hasWarn = a.warnings.length > 0;
                        return (
                          <tr
                            key={a.id}
                            className={
                              hasError
                                ? "bg-rose-50/50"
                                : hasWarn
                                ? "bg-amber-50/50"
                                : "hover:bg-slate-50/70"
                            }
                          >
                            <td className="p-3 text-slate-700">{a.period}</td>
                            <td className="p-3 font-bold text-slate-900">
                              {a.hall_name}
                              {a.is_manual === 1 && (
                                <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                                  يدوي
                                </span>
                              )}
                            </td>
                            <td className="p-3">{a.hall_grade}</td>
                            <td className="p-3 font-semibold text-[#0f4c81]">{a.subject}</td>
                            <td className="p-3">
                              {a.teacher1_name ? (
                                <div>
                                  <div className="font-semibold text-slate-900">
                                    {a.teacher1_name}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {a.teacher1_subject} • {a.teacher1_nationality}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-rose-600 font-semibold">— غير معين —</span>
                              )}
                            </td>
                            <td className="p-3">
                              {a.teacher2_name ? (
                                <div>
                                  <div className="font-semibold text-slate-900">
                                    {a.teacher2_name}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {a.teacher2_subject} • {a.teacher2_nationality}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-rose-600 font-semibold">— غير معين —</span>
                              )}
                            </td>
                            <td className="p-3 max-w-xs">
                              {a.warnings.length === 0 ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  مطابق للشروط
                                </span>
                              ) : (
                                <div className="space-y-1">
                                  {a.warnings.map((w, idx) => (
                                    <div
                                      key={idx}
                                      className={`flex items-start gap-1 text-xs px-2 py-1 rounded-lg ${
                                        w.severity === "error"
                                          ? "bg-rose-100 text-rose-800"
                                          : "bg-amber-100 text-amber-800"
                                      }`}
                                    >
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span>{w.message}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                onClick={() => openEditModal(a)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-100 hover:text-[#0f4c81] text-slate-700 text-xs font-semibold"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                تعديل
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Daily Reserves */}
                <div className="p-4 bg-teal-50/40 border-t border-slate-200">
                  <div className="flex items-center gap-2 mb-2.5">
                    <UserCheck className="w-4 h-4 text-teal-700" />
                    <h3 className="font-bold text-sm text-teal-900">
                      قائمة الاحتياط ليوم {day} ({date}) — غير المعينين للمراقبة ({dayReserves.length} معلم)
                    </h3>
                  </div>
                  {dayReserves.length === 0 ? (
                    <p className="text-xs text-slate-600">
                      جميع المعلمين مكلّفون بمراقبة اللجان في هذا اليوم.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {dayReserves.map((r) => (
                        <div
                          key={r.id}
                          className="px-3 py-1.5 rounded-xl bg-white border border-teal-200 text-xs shadow-2xs"
                        >
                          <span className="font-bold text-slate-900">{r.teacher_name}</span>
                          <span className="text-slate-500 mr-1.5">
                            ({r.teacher_subject} • {r.teacher_nationality})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Manual Edit Modal */}
      {editingAssignment && editValidation && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="font-bold text-lg text-slate-900">
                  تعديل توزيع {editingAssignment.hall_name} ({editingAssignment.hall_grade})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingAssignment.day_name} ({editingAssignment.exam_date}) •{" "}
                  {editingAssignment.period} • مادة: <strong>{editingAssignment.subject}</strong>
                </p>
              </div>
              <button
                onClick={() => setEditingAssignment(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Select Teacher 1 */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  المراقب الأول
                </label>
                <select
                  value={editT1}
                  onChange={(e) => setEditT1(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">— بدون تعيين —</option>
                  {teachers
                    .map((t) => editValidation.evaluateCandidate(t, editValidation.t2))
                    .sort((a, b) => {
                      const rank = { clean: 0, soft: 1, hard: 2 };
                      if (rank[a.status] !== rank[b.status])
                        return rank[a.status] - rank[b.status];
                      return a.proctorCount - b.proctorCount;
                    })
                    .map((c) => {
                      const tag =
                        c.status === "clean"
                          ? "✓ متاح"
                          : c.status === "soft"
                          ? "⚠ تنبيه"
                          : "✕ تعارض";
                      return (
                        <option key={c.teacher.id} value={c.teacher.id}>
                          [{tag}] {c.teacher.name} ({c.teacher.subject} - {c.teacher.nationality}) [مراقبة: {c.proctorCount}]
                        </option>
                      );
                    })}
                </select>
              </div>

              {/* Select Teacher 2 */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  المراقب الثاني
                </label>
                <select
                  value={editT2}
                  onChange={(e) => setEditT2(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">— بدون تعيين —</option>
                  {teachers
                    .map((t) => editValidation.evaluateCandidate(t, editValidation.t1))
                    .sort((a, b) => {
                      const rank = { clean: 0, soft: 1, hard: 2 };
                      if (rank[a.status] !== rank[b.status])
                        return rank[a.status] - rank[b.status];
                      return a.proctorCount - b.proctorCount;
                    })
                    .map((c) => {
                      const tag =
                        c.status === "clean"
                          ? "✓ متاح"
                          : c.status === "soft"
                          ? "⚠ تنبيه"
                          : "✕ تعارض";
                      return (
                        <option key={c.teacher.id} value={c.teacher.id}>
                          [{tag}] {c.teacher.name} ({c.teacher.subject} - {c.teacher.nationality}) [مراقبة: {c.proctorCount}]
                        </option>
                      );
                    })}
                </select>
              </div>
            </div>

            {/* Live Validation Preview */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-700">نتيجة الفحص الفوري للشروط:</div>
              {editValidation.liveWarnings.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  التعيين المختار مطابق تماماً لجميع الشروط الإجبارية والأولويات!
                </div>
              ) : (
                <div className="space-y-1.5">
                  {editValidation.liveWarnings.map((w, i) => (
                    <div
                      key={i}
                      className={`flex items-start gap-2 text-xs p-2 rounded-lg font-medium ${
                        w.severity === "error"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{w.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setEditingAssignment(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium"
              >
                إلغاء
              </button>
              <button
                onClick={handleSaveManual}
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold"
              >
                {savingEdit ? "جاري الحفظ..." : "حفظ التعديل وتحديث الاحتياط"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
