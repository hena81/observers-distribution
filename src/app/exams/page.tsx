"use client";

import React, { useEffect, useState } from "react";
import {
  CalendarDays,
  Upload,
  Download,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
} from "lucide-react";
import {
  downloadExamsTemplate,
  parseExamsExcel,
  type ParsedExamRow,
} from "@/lib/excel";
import { getArabicDayName } from "@/lib/normalize";
import type { Exam } from "@/lib/types";

export default function ExamsPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [examDate, setExamDate] = useState("");
  const [dayName, setDayName] = useState("");
  const [period, setPeriod] = useState("الفترة الأولى");
  const [grade, setGrade] = useState("العاشر");
  const [subject, setSubject] = useState("");

  const [previewRows, setPreviewRows] = useState<ParsedExamRow[] | null>(null);
  const [replaceAll, setReplaceAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const fetchExams = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/exams");
      const json = await res.json();
      setExams(json.exams ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExams();
  }, []);

  const handleDateChange = (val: string) => {
    setExamDate(val);
    const derived = getArabicDayName(val);
    if (derived) setDayName(derived);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const rows = await parseExamsExcel(file);
      if (rows.length === 0) {
        setFeedback({
          type: "err",
          text: "لم يتم العثور على اختبارات صالحة. تأكد من الأعمدة: التاريخ، اليوم، الفترة، الصف، المادة.",
        });
        return;
      }
      setPreviewRows(rows);
    } catch {
      setFeedback({ type: "err", text: "تعذر قراءة ملف الإكسل." });
    } finally {
      e.target.value = "";
    }
  };

  const confirmImport = async () => {
    if (!previewRows) return;
    setSaving(true);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: previewRows, replaceAll }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "فشل استيراد جدول الاختبارات" });
      } else {
        setExams(json.exams ?? []);
        setPreviewRows(null);
        setFeedback({
          type: "ok",
          text: `تم استيراد ${json.insertedOrUpdated} اختبار بنجاح.`,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          exam_date: examDate,
          day_name: dayName || getArabicDayName(examDate),
          period,
          grade,
          subject,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "فشل الحفظ" });
      } else {
        setExams(json.exams ?? []);
        setEditingId(null);
        setExamDate("");
        setDayName("");
        setSubject("");
        setFeedback({
          type: "ok",
          text: editingId ? "تم تحديث الاختبار." : "تم إضافة الاختبار بنجاح.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل تريد حذف هذا الاختبار؟")) return;
    const res = await fetch(`/api/exams?id=${id}`, { method: "DELETE" });
    const json = await res.json();
    setExams(json.exams ?? []);
  };

  const handleClearAll = async () => {
    if (!confirm("هل أنت متأكد من حذف جميع الاختبارات؟")) return;
    const res = await fetch("/api/exams?all=true", { method: "DELETE" });
    const json = await res.json();
    setExams(json.exams ?? []);
  };

  const startEdit = (ex: Exam) => {
    setEditingId(ex.id);
    setExamDate(ex.exam_date);
    setDayName(ex.day_name);
    setPeriod(ex.period);
    setGrade(ex.grade);
    setSubject(ex.subject);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-[#0f4c81]" />
            جدول الاختبارات
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            ارفع جدول الاختبارات من ملف Excel (التاريخ، اليوم، الفترة، الصف، المادة) أو أدخله يدوياً.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={downloadExamsTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            تحميل قالب Excel
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold cursor-pointer shadow-sm">
            <Upload className="w-4 h-4" />
            رفع جدول الاختبارات
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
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

      {previewRows && (
        <div className="bg-white rounded-2xl border-2 border-sky-400 shadow-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900 text-lg">
              معاينة جدول الاختبارات ({previewRows.length} سجل)
            </h2>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={replaceAll}
                onChange={(e) => setReplaceAll(e.target.checked)}
                className="rounded border-slate-300"
              />
              استبدال جدول الاختبارات الحالي بالكامل
            </label>
          </div>
          <div className="max-h-60 overflow-auto border border-slate-200 rounded-xl">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-100 text-slate-700 sticky top-0">
                <tr>
                  <th className="p-2.5">التاريخ</th>
                  <th className="p-2.5">اليوم</th>
                  <th className="p-2.5">الفترة</th>
                  <th className="p-2.5">الصف</th>
                  <th className="p-2.5">المادة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewRows.map((r, i) => (
                  <tr key={i}>
                    <td className="p-2.5 font-mono">{r.exam_date}</td>
                    <td className="p-2.5">{r.day_name}</td>
                    <td className="p-2.5">{r.period}</td>
                    <td className="p-2.5">{r.grade}</td>
                    <td className="p-2.5 font-semibold">{r.subject}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={confirmImport}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              <Check className="w-4 h-4" />
              {saving ? "جاري الحفظ..." : "اعتماد وحفظ الجدول"}
            </button>
            <button
              onClick={() => setPreviewRows(null)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium"
            >
              <X className="w-4 h-4" />
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Manual Add Form */}
      <form
        onSubmit={handleSaveManual}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5"
      >
        <h2 className="font-bold text-slate-900 mb-3 text-base">
          {editingId ? "تعديل اختبار" : "إضافة اختبار يدوياً"}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="date"
            required
            value={examDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <input
            type="text"
            placeholder="اليوم (يُحسب تلقائياً)"
            value={dayName}
            onChange={(e) => setDayName(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <input
            type="text"
            required
            list="periods-list"
            placeholder="الفترة"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <datalist id="periods-list">
            <option value="الفترة الأولى" />
            <option value="الفترة الثانية" />
          </datalist>
          <input
            type="text"
            required
            list="exam-grades-list"
            placeholder="الصف"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <datalist id="exam-grades-list">
            <option value="العاشر" />
            <option value="الحادي عشر" />
            <option value="الثاني عشر" />
          </datalist>
          <input
            type="text"
            required
            placeholder="المادة المختبرة"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              {editingId ? "حفظ" : "إضافة"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setExamDate("");
                  setDayName("");
                  setSubject("");
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm"
              >
                إلغاء
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Exams Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">الاختبارات المجدولة ({exams.length})</h2>
          {exams.length > 0 && (
            <button
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 border border-rose-200"
            >
              <Trash2 className="w-3.5 h-3.5" />
              حذف الكل
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="p-3.5">#</th>
                <th className="p-3.5">التاريخ</th>
                <th className="p-3.5">اليوم</th>
                <th className="p-3.5">الفترة</th>
                <th className="p-3.5">الصف</th>
                <th className="p-3.5">المادة</th>
                <th className="p-3.5 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    جاري التحميل...
                  </td>
                </tr>
              ) : exams.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    لا توجد اختبارات مضافة بعد.
                  </td>
                </tr>
              ) : (
                exams.map((ex, idx) => (
                  <tr key={ex.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5 text-slate-500">{idx + 1}</td>
                    <td className="p-3.5 font-mono">{ex.exam_date}</td>
                    <td className="p-3.5">{ex.day_name}</td>
                    <td className="p-3.5">{ex.period}</td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-xs font-medium">
                        {ex.grade}
                      </span>
                    </td>
                    <td className="p-3.5 font-semibold text-slate-900">{ex.subject}</td>
                    <td className="p-3.5 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => startEdit(ex)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          title="تعديل"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(ex.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
