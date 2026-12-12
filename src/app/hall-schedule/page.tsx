"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CalendarCheck, CheckCircle2, XCircle } from "lucide-react";
import { normalizeArabicText } from "@/lib/normalize";
import type { Exam, Hall, HallSchedule } from "@/lib/types";

export default function HallSchedulePage() {
  const [halls, setHalls] = useState<Hall[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [schedules, setSchedules] = useState<HallSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hall-schedule");
      const json = await res.json();
      setHalls(json.halls ?? []);
      setExams(json.exams ?? []);
      setSchedules(json.hallSchedules ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const scheduleMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const s of schedules) {
      map.set(`${s.hall_id}|${s.exam_date}|${s.period}`, s.is_active === 1);
    }
    return map;
  }, [schedules]);

  // Unique (exam_date, day_name, period) slots
  const slots = useMemo(() => {
    const seen = new Map<string, { exam_date: string; day_name: string; period: string; exams: Exam[] }>();
    for (const ex of exams) {
      const key = `${ex.exam_date}|${ex.period}`;
      if (!seen.has(key)) {
        seen.set(key, {
          exam_date: ex.exam_date,
          day_name: ex.day_name,
          period: ex.period,
          exams: [],
        });
      }
      seen.get(key)!.exams.push(ex);
    }
    return Array.from(seen.values()).sort((a, b) => {
      if (a.exam_date !== b.exam_date) return a.exam_date.localeCompare(b.exam_date);
      return a.period.localeCompare(b.period, "ar");
    });
  }, [exams]);

  const isHallActive = (hallId: number, examDate: string, period: string) => {
    const key = `${hallId}|${examDate}|${period}`;
    return scheduleMap.has(key) ? scheduleMap.get(key)! : true;
  };

  const toggleHall = async (hallId: number, examDate: string, period: string, nextVal: boolean) => {
    setSaving(true);
    try {
      const res = await fetch("/api/hall-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ hall_id: hallId, exam_date: examDate, period, is_active: nextVal }],
        }),
      });
      const json = await res.json();
      setSchedules(json.hallSchedules ?? []);
    } finally {
      setSaving(false);
    }
  };

  const setAllForSlot = async (
    slot: { exam_date: string; period: string; exams: Exam[] },
    active: boolean
  ) => {
    const gradeSubjects = new Set(slot.exams.map((e) => normalizeArabicText(e.grade)));
    const matchingHalls = halls.filter((h) => gradeSubjects.has(normalizeArabicText(h.grade)));
    if (matchingHalls.length === 0) return;

    setSaving(true);
    try {
      const res = await fetch("/api/hall-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: matchingHalls.map((h) => ({
            hall_id: h.id,
            exam_date: slot.exam_date,
            period: slot.period,
            is_active: active,
          })),
        }),
      });
      const json = await res.json();
      setSchedules(json.hallSchedules ?? []);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <CalendarCheck className="w-6 h-6 text-[#0f4c81]" />
          تحديد جدول القاعات
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          فعّل أو عطّل القاعات في كل يوم وفترة. يتم ربط كل قاعة بالمادة المختبرة تلقائياً بناءً على الصف الدراسي في جدول الاختبارات.
        </p>
      </div>

      {loading ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-500">
          جاري التحميل...
        </div>
      ) : exams.length === 0 || halls.length === 0 ? (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 p-5 rounded-2xl text-sm">
          يرجى أولاً إضافة <strong>القاعات</strong> و<strong>جدول الاختبارات</strong> لتتمكن من تحديد جدول القاعات.
        </div>
      ) : (
        <div className="space-y-5">
          {slots.map((slot) => {
            const examByGrade = new Map<string, Exam>();
            for (const ex of slot.exams) {
              examByGrade.set(normalizeArabicText(ex.grade), ex);
            }
            const matchingHalls = halls.filter((h) =>
              examByGrade.has(normalizeArabicText(h.grade))
            );
            const activeCount = matchingHalls.filter((h) =>
              isHallActive(h.id, slot.exam_date, slot.period)
            ).length;

            return (
              <div
                key={`${slot.exam_date}|${slot.period}`}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
              >
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-slate-900 text-base">
                        {slot.day_name} — {slot.exam_date}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold">
                        {slot.period}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      المواد المختبرة:{" "}
                      {slot.exams.map((e) => `${e.grade} (${e.subject})`).join(" • ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600 ml-2">
                      المفعّل: {activeCount} / {matchingHalls.length}
                    </span>
                    <button
                      disabled={saving}
                      onClick={() => setAllForSlot(slot, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold"
                    >
                      تفعيل الكل
                    </button>
                    <button
                      disabled={saving}
                      onClick={() => setAllForSlot(slot, false)}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-xs font-semibold"
                    >
                      تعطيل الكل
                    </button>
                  </div>
                </div>

                {matchingHalls.length === 0 ? (
                  <div className="p-5 text-sm text-slate-500">
                    لا توجد قاعات مرتبطة بالصفوف المختبرة في هذه الفترة.
                  </div>
                ) : (
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {matchingHalls.map((h) => {
                      const exam = examByGrade.get(normalizeArabicText(h.grade))!;
                      const active = isHallActive(h.id, slot.exam_date, slot.period);
                      return (
                        <button
                          key={h.id}
                          type="button"
                          disabled={saving}
                          onClick={() => toggleHall(h.id, slot.exam_date, slot.period, !active)}
                          className={`p-3.5 rounded-xl border text-right transition-all flex items-center justify-between ${
                            active
                              ? "bg-emerald-50/70 border-emerald-300 hover:bg-emerald-50"
                              : "bg-slate-50 border-slate-200 opacity-70 hover:opacity-100"
                          }`}
                        >
                          <div>
                            <div className="font-bold text-slate-900">{h.name}</div>
                            <div className="text-xs text-slate-600 mt-0.5">
                              {h.grade} — <span className="font-semibold text-[#0f4c81]">{exam.subject}</span>
                            </div>
                          </div>
                          {active ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                              <CheckCircle2 className="w-5 h-5" />
                              مفعّلة
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                              <XCircle className="w-5 h-5" />
                              معطلة
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
