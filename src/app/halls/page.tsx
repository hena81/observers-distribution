"use client";

import React, { useEffect, useState } from "react";
import { DoorOpen, Plus, Trash2, Pencil, Layers } from "lucide-react";
import type { Hall } from "@/lib/types";

const DEFAULT_GRADES = ["العاشر", "الحادي عشر", "الثاني عشر"];

export default function HallsPage() {
  const [halls, setHalls] = useState<Hall[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("العاشر");
  const [capacity, setCapacity] = useState("");
  const [notes, setNotes] = useState("");

  // Quick batch creation
  const [batchPrefix, setBatchPrefix] = useState("لجنة");
  const [batchStart, setBatchStart] = useState(1);
  const [batchCount, setBatchCount] = useState(5);
  const [batchGrade, setBatchGrade] = useState("العاشر");

  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const fetchHalls = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/halls");
      const json = await res.json();
      setHalls(json.halls ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHalls();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/halls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId ?? undefined,
        name,
        grade,
        capacity: capacity ? Number(capacity) : null,
        notes: notes || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: json.error || "تعذر حفظ القاعة" });
      return;
    }
    setHalls(json.halls ?? []);
    setEditingId(null);
    setName("");
    setCapacity("");
    setNotes("");
    setFeedback({ type: "ok", text: editingId ? "تم تحديث القاعة." : "تم إضافة القاعة بنجاح." });
  };

  const handleBatchCreate = async () => {
    setFeedback(null);
    let created = 0;
    for (let i = 0; i < batchCount; i++) {
      const num = batchStart + i;
      const res = await fetch("/api/halls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${batchPrefix.trim()} ${num}`,
          grade: batchGrade.trim(),
        }),
      });
      if (res.ok) created++;
    }
    await fetchHalls();
    setFeedback({ type: "ok", text: `تم إنشاء ${created} قاعة للصف (${batchGrade}).` });
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل تريد حذف هذه القاعة؟")) return;
    const res = await fetch(`/api/halls?id=${id}`, { method: "DELETE" });
    const json = await res.json();
    setHalls(json.halls ?? []);
  };

  const handleClearAll = async () => {
    if (!confirm("هل أنت متأكد من حذف جميع القاعات؟ سيؤدي ذلك إلى حذف الجداول والاستبعادات والتوزيعات المرتبطة بها.")) return;
    setFeedback(null);
    const res = await fetch("/api/halls?all=true", { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: json.error || "تعذر حذف القاعات" });
      return;
    }
    setHalls(json.halls ?? []);
    setFeedback({ type: "ok", text: "تم حذف جميع القاعات بنجاح." });
  };

  const startEdit = (h: Hall) => {
    setEditingId(h.id);
    setName(h.name);
    setGrade(h.grade);
    setCapacity(h.capacity ? String(h.capacity) : "");
    setNotes(h.notes ?? "");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <DoorOpen className="w-6 h-6 text-[#0f4c81]" />
          إنشاء وإدارة القاعات (اللجان)
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          أضف اللجان واربط كل لجنة بالصف الدراسي ليتم استنتاج مادة الاختبار تلقائياً من جدول الاختبارات.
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Single Hall Form */}
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3"
        >
          <h2 className="font-bold text-slate-900 text-base">
            {editingId ? "تعديل قاعة" : "إضافة قاعة جديدة"}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">اسم / رقم اللجنة</label>
              <input
                type="text"
                required
                placeholder="مثال: لجنة 1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">الصف الدراسي</label>
              <input
                type="text"
                required
                list="grades-list"
                placeholder="مثال: العاشر"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <datalist id="grades-list">
                {DEFAULT_GRADES.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">السعة (اختياري)</label>
              <input
                type="number"
                min={1}
                placeholder="مثال: 25"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ملاحظات / الموقع</label>
              <input
                type="text"
                placeholder="مثال: الدور الأول"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              {editingId ? "حفظ التعديل" : "إضافة القاعة"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setName("");
                  setCapacity("");
                  setNotes("");
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm"
              >
                إلغاء
              </button>
            )}
          </div>
        </form>

        {/* Batch Create */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
          <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0f4c81]" />
            إنشاء مجموعة قاعات دفعة واحدة
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">البادئة</label>
              <input
                type="text"
                value={batchPrefix}
                onChange={(e) => setBatchPrefix(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">من رقم</label>
              <input
                type="number"
                min={1}
                value={batchStart}
                onChange={(e) => setBatchStart(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">العدد</label>
              <input
                type="number"
                min={1}
                max={50}
                value={batchCount}
                onChange={(e) => setBatchCount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">الصف</label>
              <input
                type="text"
                list="grades-list"
                value={batchGrade}
                onChange={(e) => setBatchGrade(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleBatchCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            توليد القاعات ({batchCount})
          </button>
        </div>
      </div>

      {/* Halls Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">القاعات المسجلة ({halls.length})</h2>
          {halls.length > 0 && (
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
                <th className="p-3.5">اسم اللجنة / القاعة</th>
                <th className="p-3.5">الصف الدراسي</th>
                <th className="p-3.5">السعة</th>
                <th className="p-3.5">ملاحظات</th>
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
              ) : halls.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    لم يتم إنشاء أي قاعات بعد.
                  </td>
                </tr>
              ) : (
                halls.map((h, i) => (
                  <tr key={h.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5 text-slate-500">{i + 1}</td>
                    <td className="p-3.5 font-bold text-slate-900">{h.name}</td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-xs font-medium">
                        {h.grade}
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-700">{h.capacity ?? "—"}</td>
                    <td className="p-3.5 text-slate-600">{h.notes ?? "—"}</td>
                    <td className="p-3.5 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => startEdit(h)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          title="تعديل"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(h.id)}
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
