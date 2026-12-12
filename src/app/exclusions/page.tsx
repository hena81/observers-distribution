"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ShieldBan, Plus, Trash2, Search } from "lucide-react";
import type { Exclusion, Hall, Teacher } from "@/lib/types";

export default function ExclusionsPage() {
  const [exclusions, setExclusions] = useState<Exclusion[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [halls, setHalls] = useState<Hall[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedTeacherIds, setSelectedTeacherIds] = useState<number[]>([]);
  const [selectedHallIds, setSelectedHallIds] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const [teacherSearch, setTeacherSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/exclusions");
      const json = await res.json();
      setExclusions(json.exclusions ?? []);
      setTeachers(json.teachers ?? []);
      setHalls(json.halls ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.civil_id.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q)
    );
  }, [teachers, teacherSearch]);

  const toggleTeacher = (id: number) => {
    setSelectedTeacherIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleHall = (id: number) => {
    setSelectedHallIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (selectedTeacherIds.length === 0 || selectedHallIds.length === 0) {
      setFeedback({ type: "err", text: "اختر معلماً واحداً ولجنة واحدة على الأقل." });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/exclusions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherIds: selectedTeacherIds,
          hallIds: selectedHallIds,
          reason: reason || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "فشل إضافة الاستبعاد" });
      } else {
        setExclusions(json.exclusions ?? []);
        setSelectedTeacherIds([]);
        setSelectedHallIds([]);
        setReason("");
        setFeedback({
          type: "ok",
          text: `تم تسجيل ${json.added} استبعاد بنجاح. لن يتم توزيع هؤلاء المعلمين على اللجان المحددة نهائياً.`,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    const res = await fetch(`/api/exclusions?id=${id}`, { method: "DELETE" });
    const json = await res.json();
    setExclusions(json.exclusions ?? []);
  };

  const handleClearAll = async () => {
    if (!confirm("هل أنت متأكد من حذف جميع الاستبعادات؟")) return;
    setFeedback(null);
    const res = await fetch("/api/exclusions?all=true", { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: json.error || "تعذر حذف الاستبعادات" });
      return;
    }
    setExclusions(json.exclusions ?? []);
    setFeedback({ type: "ok", text: "تم حذف جميع الاستبعادات بنجاح." });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldBan className="w-6 h-6 text-rose-600" />
          استبعاد من لجان
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          حدد المعلمين المستبعدين من دخول لجان محددة. يلتزم محرك التوزيع بهذا الشرط بشكل إجباري ولا يكسره أبداً.
        </p>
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

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Select Teachers */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 text-sm">
                1. اختر المعلم / المعلمين ({selectedTeacherIds.length} محدد)
              </label>
              {selectedTeacherIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTeacherIds([])}
                  className="text-xs text-rose-600 hover:underline"
                >
                  مسح التحديد
                </button>
              )}
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="بحث عن معلم..."
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
              {filteredTeachers.map((t) => {
                const checked = selectedTeacherIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className={`flex items-center justify-between p-2.5 text-sm cursor-pointer hover:bg-slate-50 ${
                      checked ? "bg-rose-50/70" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTeacher(t.id)}
                        className="rounded border-slate-300 text-rose-600"
                      />
                      <span className="font-medium text-slate-900">{t.name}</span>
                    </div>
                    <span className="text-xs text-slate-500">{t.subject}</span>
                  </label>
                );
              })}
              {filteredTeachers.length === 0 && (
                <p className="p-4 text-center text-xs text-slate-500">لا يوجد معلمون</p>
              )}
            </div>
          </div>

          {/* Select Halls */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 text-sm">
                2. اختر اللجنة / اللجان المستبعد منها ({selectedHallIds.length} محددة)
              </label>
              {selectedHallIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedHallIds([])}
                  className="text-xs text-rose-600 hover:underline"
                >
                  مسح التحديد
                </button>
              )}
            </div>
            <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {halls.map((h) => {
                const checked = selectedHallIds.includes(h.id);
                return (
                  <label
                    key={h.id}
                    className={`flex items-center justify-between p-2.5 rounded-lg border text-sm cursor-pointer ${
                      checked
                        ? "bg-rose-50 border-rose-300 text-rose-900"
                        : "bg-slate-50/60 border-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleHall(h.id)}
                        className="rounded border-slate-300 text-rose-600"
                      />
                      <span className="font-semibold">{h.name}</span>
                    </div>
                    <span className="text-xs text-slate-500">{h.grade}</span>
                  </label>
                );
              })}
              {halls.length === 0 && (
                <p className="p-4 text-center text-xs text-slate-500 col-span-2">لا توجد قاعات</p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <input
            type="text"
            placeholder="سبب الاستبعاد (اختياري، مثال: قرابة طالب باللجنة)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {saving ? "جاري الحفظ..." : "إضافة الاستبعاد"}
          </button>
        </div>
      </form>

      {/* Exclusions List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">
            قائمة الاستبعادات الحالية ({exclusions.length})
          </h2>
          {exclusions.length > 0 && (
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
                <th className="p-3.5">اسم المعلم</th>
                <th className="p-3.5">الرقم المدني</th>
                <th className="p-3.5">المادة</th>
                <th className="p-3.5">اللجنة المستبعد منها</th>
                <th className="p-3.5">السبب</th>
                <th className="p-3.5 text-center">إزالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    جاري التحميل...
                  </td>
                </tr>
              ) : exclusions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    لا توجد حالات استبعاد مسجلة.
                  </td>
                </tr>
              ) : (
                exclusions.map((ex, i) => (
                  <tr key={ex.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5 text-slate-500">{i + 1}</td>
                    <td className="p-3.5 font-semibold text-slate-900">{ex.teacher_name}</td>
                    <td className="p-3.5 font-mono text-slate-600">{ex.teacher_civil_id}</td>
                    <td className="p-3.5">{ex.teacher_subject}</td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 text-xs font-semibold">
                        {ex.hall_name} ({ex.hall_grade})
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-600">{ex.reason ?? "—"}</td>
                    <td className="p-3.5 text-center">
                      <button
                        onClick={() => handleDelete(ex.id)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                        title="حذف الاستبعاد"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
