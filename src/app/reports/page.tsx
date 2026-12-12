"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  FileSpreadsheet,
  Printer,
  ClipboardList,
  UserCheck,
  User,
  BarChart3,
} from "lucide-react";
import { exportDistributionToExcel } from "@/lib/excel";
import type { Assignment, Reserve, TeacherStats } from "@/lib/types";

type ReportTab = "daily-halls" | "daily-reserves" | "per-teacher" | "fairness";

export default function ReportsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [reserves, setReserves] = useState<Reserve[]>([]);
  const [stats, setStats] = useState<TeacherStats[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<ReportTab>("daily-halls");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [teacherFilter, setTeacherFilter] = useState<string>("ALL");
  const [schoolName, setSchoolName] = useState("مدرسة المرحلة الثانوية — لجنة الكنترول والاختبارات");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/distribution");
        const json = await res.json();
        setAssignments(json.assignments ?? []);
        setReserves(json.reserves ?? []);
        setStats(json.stats ?? []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const dates = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of assignments) map.set(a.exam_date, a.day_name);
    for (const r of reserves) map.set(r.exam_date, r.day_name);
    return Array.from(map.entries())
      .map(([date, day]) => ({ date, day }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [assignments, reserves]);

  const filteredDates =
    dateFilter === "ALL" ? dates : dates.filter((d) => d.date === dateFilter);

  const filteredTeachers =
    teacherFilter === "ALL"
      ? stats
      : stats.filter((s) => String(s.teacher_id) === teacherFilter);

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-[#0f4c81]" />
            التقارير والطباعة والتصدير
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            اطبع كشوف اللجان اليومية والاحتياط والجدول الفردي لكل معلم أو صدّر ملف Excel متكامل.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => exportDistributionToExcel(assignments, reserves, stats)}
            disabled={assignments.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            تصدير Excel الشامل
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold shadow-sm"
          >
            <Printer className="w-4 h-4" />
            طباعة الكشف الحالي
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab("daily-halls")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold ${
              activeTab === "daily-halls"
                ? "bg-[#0f4c81] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            كشف اللجان اليومي
          </button>
          <button
            onClick={() => setActiveTab("daily-reserves")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold ${
              activeTab === "daily-reserves"
                ? "bg-[#0f4c81] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <UserCheck className="w-4 h-4" />
            كشف الاحتياط اليومي
          </button>
          <button
            onClick={() => setActiveTab("per-teacher")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold ${
              activeTab === "per-teacher"
                ? "bg-[#0f4c81] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <User className="w-4 h-4" />
            الجدول الفردي للمعلم
          </button>
          <button
            onClick={() => setActiveTab("fairness")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold ${
              activeTab === "fairness"
                ? "bg-[#0f4c81] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            إحصائيات العدالة
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              عنوان الترويسة عند الطباعة
            </label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {(activeTab === "daily-halls" || activeTab === "daily-reserves") && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                تصفية حسب التاريخ
              </label>
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="ALL">جميع الأيام</option>
                {dates.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.day} — {d.date}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeTab === "per-teacher" && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                اختر المعلم
              </label>
              <select
                value={teacherFilter}
                onChange={(e) => setTeacherFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="ALL">جميع المعلمين ({stats.length})</option>
                {stats.map((s) => (
                  <option key={s.teacher_id} value={String(s.teacher_id)}>
                    {s.name} ({s.subject})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-500">
          جاري التحميل...
        </div>
      ) : assignments.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-500">
          لا توجد بيانات توزيع للطباعة بعد. يرجى تشغيل التوزيع التلقائي أولاً.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Tab 1: Daily Halls */}
          {activeTab === "daily-halls" &&
            filteredDates.map((d, idx) => {
              const dayRows = assignments.filter((a) => a.exam_date === d.date);
              return (
                <div
                  key={d.date}
                  className={`bg-white rounded-2xl border border-slate-200 shadow-sm p-6 print:border-none print:shadow-none print:p-0 ${
                    idx < filteredDates.length - 1 ? "print-break-after" : ""
                  }`}
                >
                  <div className="text-center border-b border-slate-300 pb-3 mb-4">
                    <p className="text-sm font-bold text-slate-700">{schoolName}</p>
                    <h2 className="text-xl font-bold text-slate-900 mt-1">
                      كشف توزيع المراقبين على اللجان — يوم {d.day} ({d.date})
                    </h2>
                  </div>

                  <table className="w-full text-sm text-right border border-slate-300">
                    <thead className="bg-slate-100 text-slate-800">
                      <tr>
                        <th className="p-2.5 border border-slate-300">الفترة</th>
                        <th className="p-2.5 border border-slate-300">اللجنة</th>
                        <th className="p-2.5 border border-slate-300">الصف</th>
                        <th className="p-2.5 border border-slate-300">المادة</th>
                        <th className="p-2.5 border border-slate-300">المراقب الأول</th>
                        <th className="p-2.5 border border-slate-300">التوقيع</th>
                        <th className="p-2.5 border border-slate-300">المراقب الثاني</th>
                        <th className="p-2.5 border border-slate-300">التوقيع</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dayRows.map((a) => (
                        <tr key={a.id}>
                          <td className="p-2.5 border border-slate-300">{a.period}</td>
                          <td className="p-2.5 border border-slate-300 font-bold">{a.hall_name}</td>
                          <td className="p-2.5 border border-slate-300">{a.hall_grade}</td>
                          <td className="p-2.5 border border-slate-300">{a.subject}</td>
                          <td className="p-2.5 border border-slate-300 font-semibold">
                            {a.teacher1_name ?? "—"}
                          </td>
                          <td className="p-2.5 border border-slate-300 w-24"></td>
                          <td className="p-2.5 border border-slate-300 font-semibold">
                            {a.teacher2_name ?? "—"}
                          </td>
                          <td className="p-2.5 border border-slate-300 w-24"></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="mt-6 flex justify-between text-xs text-slate-700 pt-4">
                    <div>رئيس الكنترول: ........................................</div>
                    <div>مدير المدرسة: ........................................</div>
                  </div>
                </div>
              );
            })}

          {/* Tab 2: Daily Reserves */}
          {activeTab === "daily-reserves" &&
            filteredDates.map((d, idx) => {
              const dayRes = reserves.filter((r) => r.exam_date === d.date);
              return (
                <div
                  key={d.date}
                  className={`bg-white rounded-2xl border border-slate-200 shadow-sm p-6 print:border-none print:shadow-none print:p-0 ${
                    idx < filteredDates.length - 1 ? "print-break-after" : ""
                  }`}
                >
                  <div className="text-center border-b border-slate-300 pb-3 mb-4">
                    <p className="text-sm font-bold text-slate-700">{schoolName}</p>
                    <h2 className="text-xl font-bold text-slate-900 mt-1">
                      كشف المعلمين الاحتياط — يوم {d.day} ({d.date})
                    </h2>
                  </div>

                  <table className="w-full text-sm text-right border border-slate-300">
                    <thead className="bg-slate-100 text-slate-800">
                      <tr>
                        <th className="p-2.5 border border-slate-300 w-12">#</th>
                        <th className="p-2.5 border border-slate-300">الرقم المدني</th>
                        <th className="p-2.5 border border-slate-300">اسم المعلم</th>
                        <th className="p-2.5 border border-slate-300">التخصص</th>
                        <th className="p-2.5 border border-slate-300">الجنسية</th>
                        <th className="p-2.5 border border-slate-300">التوقيع بالحضور</th>
                        <th className="p-2.5 border border-slate-300">ملاحظات التكليف</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dayRes.map((r, i) => (
                        <tr key={r.id}>
                          <td className="p-2.5 border border-slate-300">{i + 1}</td>
                          <td className="p-2.5 border border-slate-300 font-mono">
                            {r.teacher_civil_id}
                          </td>
                          <td className="p-2.5 border border-slate-300 font-semibold">
                            {r.teacher_name}
                          </td>
                          <td className="p-2.5 border border-slate-300">{r.teacher_subject}</td>
                          <td className="p-2.5 border border-slate-300">
                            {r.teacher_nationality}
                          </td>
                          <td className="p-2.5 border border-slate-300 w-28"></td>
                          <td className="p-2.5 border border-slate-300 w-36"></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}

          {/* Tab 3: Per-teacher Individual Schedule */}
          {activeTab === "per-teacher" && (
            <div className="grid grid-cols-1 gap-6">
              {filteredTeachers.map((st) => {
                const tAssign = assignments.filter(
                  (a) => a.teacher1_id === st.teacher_id || a.teacher2_id === st.teacher_id
                );
                const tRes = reserves.filter((r) => r.teacher_id === st.teacher_id);

                const timeline = [
                  ...tAssign.map((a) => ({
                    date: a.exam_date,
                    day: a.day_name,
                    period: a.period,
                    type: "مراقبة",
                    hall: a.hall_name ?? "",
                    grade: a.hall_grade ?? "",
                    subject: a.subject,
                  })),
                  ...tRes.map((r) => ({
                    date: r.exam_date,
                    day: r.day_name,
                    period: "اليوم بالكامل",
                    type: "احتياط",
                    hall: "—",
                    grade: "—",
                    subject: "—",
                  })),
                ].sort((a, b) => a.date.localeCompare(b.date));

                return (
                  <div
                    key={st.teacher_id}
                    className="print-avoid-break bg-white rounded-2xl border border-slate-200 shadow-sm p-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200 pb-3 mb-3 gap-2">
                      <div>
                        <p className="text-xs text-slate-500">{schoolName}</p>
                        <h3 className="font-bold text-lg text-slate-900">
                          جدول تكليف المعلم: {st.name}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          الرقم المدني: <span className="font-mono">{st.civil_id}</span> • المادة:{" "}
                          {st.subject} • الجنسية: {st.nationality}
                        </p>
                      </div>
                      <div className="flex gap-2 text-xs font-bold">
                        <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-800">
                          مراقبة: {st.proctor_count}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-teal-100 text-teal-800">
                          احتياط: {st.reserve_count}
                        </span>
                      </div>
                    </div>

                    <table className="w-full text-sm text-right border border-slate-200">
                      <thead className="bg-slate-50 text-slate-700">
                        <tr>
                          <th className="p-2 border border-slate-200">التاريخ</th>
                          <th className="p-2 border border-slate-200">اليوم</th>
                          <th className="p-2 border border-slate-200">نوع التكليف</th>
                          <th className="p-2 border border-slate-200">الفترة</th>
                          <th className="p-2 border border-slate-200">اللجنة</th>
                          <th className="p-2 border border-slate-200">الصف</th>
                          <th className="p-2 border border-slate-200">المادة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {timeline.map((item, idx) => (
                          <tr
                            key={idx}
                            className={item.type === "احتياط" ? "bg-teal-50/40" : ""}
                          >
                            <td className="p-2 border border-slate-200 font-mono">{item.date}</td>
                            <td className="p-2 border border-slate-200">{item.day}</td>
                            <td className="p-2 border border-slate-200 font-bold">
                              {item.type}
                            </td>
                            <td className="p-2 border border-slate-200">{item.period}</td>
                            <td className="p-2 border border-slate-200 font-semibold">{item.hall}</td>
                            <td className="p-2 border border-slate-200">{item.grade}</td>
                            <td className="p-2 border border-slate-200">{item.subject}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tab 4: Fairness Statistics */}
          {activeTab === "fairness" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="text-center border-b border-slate-200 pb-3 mb-4">
                <p className="text-sm font-bold text-slate-700">{schoolName}</p>
                <h2 className="text-xl font-bold text-slate-900 mt-1">
                  ملخص إحصائي لعدالة توزيع المراقبة والاحتياط
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right border border-slate-200">
                  <thead className="bg-slate-50 text-slate-700">
                    <tr>
                      <th className="p-2.5 border border-slate-200">#</th>
                      <th className="p-2.5 border border-slate-200">الرقم المدني</th>
                      <th className="p-2.5 border border-slate-200">اسم المعلم</th>
                      <th className="p-2.5 border border-slate-200">المادة</th>
                      <th className="p-2.5 border border-slate-200">الجنسية</th>
                      <th className="p-2.5 border border-slate-200 text-center">مرات المراقبة</th>
                      <th className="p-2.5 border border-slate-200 text-center">مرات الاحتياط</th>
                      <th className="p-2.5 border border-slate-200">اللجان المسندة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.map((s, idx) => (
                      <tr key={s.teacher_id} className="hover:bg-slate-50">
                        <td className="p-2.5 border border-slate-200 text-slate-500">{idx + 1}</td>
                        <td className="p-2.5 border border-slate-200 font-mono">{s.civil_id}</td>
                        <td className="p-2.5 border border-slate-200 font-semibold">{s.name}</td>
                        <td className="p-2.5 border border-slate-200">{s.subject}</td>
                        <td className="p-2.5 border border-slate-200">{s.nationality}</td>
                        <td className="p-2.5 border border-slate-200 text-center font-bold text-[#0f4c81]">
                          {s.proctor_count}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-center font-bold text-teal-700">
                          {s.reserve_count}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-xs text-slate-600">
                          {s.halls_assigned.join("، ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
