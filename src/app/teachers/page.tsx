"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Upload,
  Download,
  Plus,
  Trash2,
  Pencil,
  Search,
  Check,
  X,
  Users,
} from "lucide-react";
import {
  downloadTeachersTemplate,
  parseTeachersExcel,
  type ParsedTeacherRow,
} from "@/lib/excel";
import type { Teacher } from "@/lib/types";

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [nationalityFilter, setNationalityFilter] = useState("ALL");

  // Manual form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [civilId, setCivilId] = useState("");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [nationality, setNationality] = useState("");

  // Excel preview
  const [previewRows, setPreviewRows] = useState<ParsedTeacherRow[] | null>(null);
  const [replaceAll, setReplaceAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const fetchTeachers = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/teachers");
      const json = await res.json();
      setTeachers(json.teachers ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeachers();
  }, []);

  const subjects = useMemo(
    () => Array.from(new Set(teachers.map((t) => t.subject))).sort((a, b) => a.localeCompare(b, "ar")),
    [teachers]
  );

  const nationalities = useMemo(
    () => Array.from(new Set(teachers.map((t) => t.nationality))).sort((a, b) => a.localeCompare(b, "ar")),
    [teachers]
  );

  const filteredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      if (subjectFilter !== "ALL" && t.subject !== subjectFilter) return false;
      if (nationalityFilter !== "ALL" && t.nationality !== nationalityFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.civil_id.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.nationality.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [teachers, subjectFilter, nationalityFilter, search]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const rows = await parseTeachersExcel(file);
      if (rows.length === 0) {
        setFeedback({
          type: "err",
          text: "لم يتم العثور على صفوف صالحة. تأكد من وجود الأعمدة: الرقم المدني، الاسم، المادة، الجنسية.",
        });
        return;
      }
      setPreviewRows(rows);
    } catch {
      setFeedback({ type: "err", text: "تعذر قراءة ملف الإكسل. تأكد من صيغة الملف." });
    } finally {
      e.target.value = "";
    }
  };

  const confirmImport = async () => {
    if (!previewRows) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: previewRows, replaceAll }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "فشل استيراد البيانات" });
      } else {
        setTeachers(json.teachers ?? []);
        setPreviewRows(null);
        setFeedback({
          type: "ok",
          text: `تم استيراد ${json.insertedOrUpdated} معلم بنجاح${
            json.skipped > 0 ? ` (تم تخطي ${json.skipped} صف غير مكتمل)` : ""
          }.`,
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
      const res = await fetch("/api/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          civil_id: civilId,
          name,
          subject,
          nationality,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "فشل الحفظ" });
      } else {
        setTeachers(json.teachers ?? []);
        setEditingId(null);
        setCivilId("");
        setName("");
        setSubject("");
        setNationality("");
        setFeedback({
          type: "ok",
          text: editingId ? "تم تحديث بيانات المعلم بنجاح." : "تم إضافة المعلم بنجاح.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل تريد حذف هذا المعلم؟")) return;
    const res = await fetch(`/api/teachers?id=${id}`, { method: "DELETE" });
    const json = await res.json();
    setTeachers(json.teachers ?? []);
  };

  const handleClearAll = async () => {
    if (!confirm("هل أنت متأكد من حذف جميع المعلمين؟ سيؤثر ذلك على التوزيعات الحالية.")) return;
    const res = await fetch("/api/teachers?all=true", { method: "DELETE" });
    const json = await res.json();
    setTeachers(json.teachers ?? []);
  };

  const startEdit = (t: Teacher) => {
    setEditingId(t.id);
    setCivilId(t.civil_id);
    setName(t.name);
    setSubject(t.subject);
    setNationality(t.nationality);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-[#0f4c81]" />
            إدارة المعلمين (استيراد Excel)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            ارفع ملف Excel يحتوي على: <strong>الرقم المدني، الاسم، المادة، الجنسية</strong> أو أضف المعلمين يدوياً.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={downloadTeachersTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            تحميل قالب Excel
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold cursor-pointer shadow-sm">
            <Upload className="w-4 h-4" />
            رفع ملف Excel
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

      {/* Excel Preview Modal/Panel */}
      {previewRows && (
        <div className="bg-white rounded-2xl border-2 border-sky-400 shadow-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900 text-lg">
                معاينة ملف المعلمين ({previewRows.length} سجل)
              </h2>
              <p className="text-xs text-slate-500">
                تحقق من الأعمدة قبل الاعتماد. الصفوف التي تفتقد الرقم المدني أو المادة سيتم تخطيها.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={replaceAll}
                onChange={(e) => setReplaceAll(e.target.checked)}
                className="rounded border-slate-300"
              />
              استبدال قائمة المعلمين الحالية بالكامل
            </label>
          </div>

          <div className="max-h-64 overflow-auto border border-slate-200 rounded-xl">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-100 text-slate-700 sticky top-0">
                <tr>
                  <th className="p-2.5">#</th>
                  <th className="p-2.5">الرقم المدني</th>
                  <th className="p-2.5">الاسم</th>
                  <th className="p-2.5">المادة</th>
                  <th className="p-2.5">الجنسية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewRows.slice(0, 50).map((r, i) => (
                  <tr key={i} className={!r.civil_id || !r.subject || !r.nationality ? "bg-rose-50" : ""}>
                    <td className="p-2.5 text-slate-500">{i + 1}</td>
                    <td className="p-2.5 font-mono">{r.civil_id || "— ناقص —"}</td>
                    <td className="p-2.5">{r.name || "— ناقص —"}</td>
                    <td className="p-2.5">{r.subject || "— ناقص —"}</td>
                    <td className="p-2.5">{r.nationality || "— ناقص —"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {previewRows.length > 50 && (
            <p className="text-xs text-slate-500">يتم عرض أول 50 صفاً فقط في المعاينة.</p>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={confirmImport}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              <Check className="w-4 h-4" />
              {saving ? "جاري الاستيراد..." : "اعتماد وحفظ البيانات"}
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

      {/* Manual Add/Edit Form */}
      <form
        onSubmit={handleSaveManual}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5"
      >
        <h2 className="font-bold text-slate-900 mb-3 text-base">
          {editingId ? "تعديل بيانات معلم" : "إضافة معلم يدوياً"}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            required
            placeholder="الرقم المدني"
            value={civilId}
            onChange={(e) => setCivilId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <input
            type="text"
            required
            placeholder="الاسم الكامل"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <input
            type="text"
            required
            placeholder="المادة (مثال: الرياضيات)"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <input
            type="text"
            required
            placeholder="الجنسية (مثال: كويتي)"
            value={nationality}
            onChange={(e) => setNationality(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              {editingId ? "حفظ التعديل" : "إضافة"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setCivilId("");
                  setName("");
                  setSubject("");
                  setNationality("");
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm"
              >
                إلغاء
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Filters & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="بحث بالاسم أو الرقم المدني..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="ALL">جميع المواد</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={nationalityFilter}
              onChange={(e) => setNationalityFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="ALL">جميع الجنسيات</option>
              {nationalities.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-600 font-medium">
              العدد: {filteredTeachers.length}
            </span>
            {teachers.length > 0 && (
              <button
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 border border-rose-200"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف الكل
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="p-3.5">#</th>
                <th className="p-3.5">الرقم المدني</th>
                <th className="p-3.5">الاسم</th>
                <th className="p-3.5">المادة</th>
                <th className="p-3.5">الجنسية</th>
                <th className="p-3.5 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    جاري التحميل...
                  </td>
                </tr>
              ) : filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    لا توجد بيانات معلمين مطابقة.
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((t, idx) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5 text-slate-500">{idx + 1}</td>
                    <td className="p-3.5 font-mono text-slate-700">{t.civil_id}</td>
                    <td className="p-3.5 font-semibold text-slate-900">{t.name}</td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 text-xs font-medium">
                        {t.subject}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          t.nationality.includes("كويت")
                            ? "bg-indigo-50 text-indigo-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {t.nationality}
                      </span>
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => startEdit(t)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          title="تعديل"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(t.id)}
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
