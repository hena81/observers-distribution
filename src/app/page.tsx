"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  DoorOpen,
  CalendarDays,
  ShieldBan,
  Shuffle,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Sparkles,
  FileSpreadsheet,
} from "lucide-react";
import type { Assignment, Exam, Exclusion, Hall, Teacher, TeacherStats } from "@/lib/types";

interface DashboardState {
  teachers: Teacher[];
  halls: Hall[];
  exams: Exam[];
  exclusions: Exclusion[];
  assignments: Assignment[];
  stats: TeacherStats[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoLoading, setDemoLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tRes, hRes, eRes, exRes, dRes] = await Promise.all([
        fetch("/api/teachers"),
        fetch("/api/halls"),
        fetch("/api/exams"),
        fetch("/api/exclusions"),
        fetch("/api/distribution"),
      ]);
      const [tJson, hJson, eJson, exJson, dJson] = await Promise.all([
        tRes.json(),
        hRes.json(),
        eRes.json(),
        exRes.json(),
        dRes.json(),
      ]);
      setData({
        teachers: tJson.teachers ?? [],
        halls: hJson.halls ?? [],
        exams: eJson.exams ?? [],
        exclusions: exJson.exclusions ?? [],
        assignments: dJson.assignments ?? [],
        stats: dJson.stats ?? [],
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleLoadDemo = async () => {
    setDemoLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/demo", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setMessage(json.error || "تعذر تحميل البيانات التجريبية");
      } else {
        setMessage("تم تحميل البيانات التجريبية بنجاح. يمكنك الآن تجربة التوزيع التلقائي!");
        await loadAll();
      }
    } finally {
      setDemoLoading(false);
    }
  };

  const warningAssignments =
    data?.assignments.filter((a) => a.warnings && a.warnings.length > 0).length ?? 0;

  const isEmpty =
    data &&
    data.teachers.length === 0 &&
    data.halls.length === 0 &&
    data.exams.length === 0;

  const minProctor =
    data && data.stats.length > 0
      ? Math.min(...data.stats.map((s) => s.proctor_count))
      : 0;
  const maxProctor =
    data && data.stats.length > 0
      ? Math.max(...data.stats.map((s) => s.proctor_count))
      : 0;

  const steps = [
    {
      num: 1,
      title: "رفع بيانات المعلمين",
      desc: "استيراد ملف Excel (الرقم المدني، الاسم، المادة، الجنسية) أو الإضافة يدوياً.",
      href: "/teachers",
      done: (data?.teachers.length ?? 0) > 0,
      count: `${data?.teachers.length ?? 0} معلم`,
    },
    {
      num: 2,
      title: "إنشاء القاعات (اللجان)",
      desc: "تعريف القاعات وربط كل قاعة بالصف الدراسي الخاص بها.",
      href: "/halls",
      done: (data?.halls.length ?? 0) > 0,
      count: `${data?.halls.length ?? 0} قاعة`,
    },
    {
      num: 3,
      title: "رفع جدول الاختبارات",
      desc: "تحديد التواريخ والأيام والفترات والصفوف والمواد المختبرة.",
      href: "/exams",
      done: (data?.exams.length ?? 0) > 0,
      count: `${data?.exams.length ?? 0} اختبار`,
    },
    {
      num: 4,
      title: "تحديد جدول القاعات",
      desc: "مراجعة القاعات المفعّلة في كل يوم وفترة وربطها تلقائياً بالمادة.",
      href: "/hall-schedule",
      done: (data?.halls.length ?? 0) > 0 && (data?.exams.length ?? 0) > 0,
      count: "تفعيل اللجان",
    },
    {
      num: 5,
      title: "استبعاد من لجان",
      desc: "تحديد المعلمين المستبعدين من دخول لجان محددة قبل التوزيع.",
      href: "/exclusions",
      done: true,
      count: `${data?.exclusions.length ?? 0} استبعاد`,
    },
    {
      num: 6,
      title: "تشغيل التوزيع والاحتياط",
      desc: "توليد التوزيع التلقائي، مراجعة الاحتياط، والتعديل اليدوي أو التصدير.",
      href: "/distribution",
      done: (data?.assignments.length ?? 0) > 0,
      count: `${data?.assignments.length ?? 0} لجنة موزعة`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            لوحة التحكم — توزيع المعلمين على القاعات
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            نظام متكامل لإدارة مراقبة الاختبارات، تطبيق شروط العدالة ومنع التكرار، وإعداد كشوف الاحتياط.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isEmpty && (
            <button
              onClick={handleLoadDemo}
              disabled={demoLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {demoLoading ? "جاري التحميل..." : "تحميل بيانات تجريبية للاختبار"}
            </button>
          )}
          <Link
            href="/distribution"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0f4c81] hover:bg-[#0c3d68] text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <Shuffle className="w-4 h-4" />
            صفحة التوزيع والاحتياط
          </Link>
        </div>
      </div>

      {message && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
          {message}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500 font-medium">إجمالي المعلمين</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">
              {loading ? "—" : data?.teachers.length ?? 0}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-sky-50 text-sky-600">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500 font-medium">القاعات واللجان</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">
              {loading ? "—" : data?.halls.length ?? 0}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600">
            <DoorOpen className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500 font-medium">الاختبارات المجدولة</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">
              {loading ? "—" : data?.exams.length ?? 0}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
            <CalendarDays className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500 font-medium">حالة التوزيع والتنبيهات</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">
              {loading ? "—" : data?.assignments.length ?? 0}
            </p>
            {data && data.assignments.length > 0 && (
              <p className="text-xs mt-1 text-slate-500">
                العدالة: {minProctor} إلى {maxProctor} مراقبة
              </p>
            )}
          </div>
          <div
            className={`p-3 rounded-xl ${
              warningAssignments > 0
                ? "bg-amber-50 text-amber-600"
                : "bg-teal-50 text-teal-600"
            }`}
          >
            {warningAssignments > 0 ? (
              <AlertTriangle className="w-6 h-6" />
            ) : (
              <CheckCircle2 className="w-6 h-6" />
            )}
          </div>
        </div>
      </div>

      {/* Workflow Steps */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">خطوات العمل بالترتيب</h2>
          <Link
            href="/reports"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0f4c81] hover:underline"
          >
            <FileSpreadsheet className="w-4 h-4" />
            التقارير والطباعة
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {steps.map((s) => (
            <Link
              key={s.num}
              href={s.href}
              className="group p-4 rounded-xl border border-slate-200 hover:border-sky-400 hover:shadow-md transition-all bg-slate-50/50 hover:bg-white flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#0f4c81] text-white text-xs font-bold">
                    {s.num}
                  </span>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                      s.done
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {s.count}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 group-hover:text-[#0f4c81] transition-colors">
                  {s.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{s.desc}</p>
              </div>
              <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-[#0f4c81]">
                <span>فتح الصفحة</span>
                <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Rules Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-3">
          <ShieldBan className="w-5 h-5 text-[#0f4c81]" />
          <h2 className="text-lg font-bold text-slate-900">القواعد المطبقة في محرك التوزيع</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-slate-700">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="font-bold text-emerald-700">✓ شروط إجبارية لا تُكسر:</span>
            <ul className="mt-1.5 space-y-1 list-disc list-inside text-xs text-slate-600">
              <li>عدم تعيين المعلم في لجنة مستبعد منها.</li>
              <li>منع مراقبة المعلم لاختبار المادة التي يدرسها.</li>
              <li>عدم تكرار المعلم في نفس اللجنة أو نفس التاريخ أو نفس اليوم.</li>
              <li>تعيين معلمين اثنين (2) في كل لجنة مفعّلة.</li>
            </ul>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="font-bold text-sky-700">★ أولويات التنوع والعدالة والاحتياط:</span>
            <ul className="mt-1.5 space-y-1 list-disc list-inside text-xs text-slate-600">
              <li>عدم وجود أكثر من معلم واحد بجنسية «كويتي» في نفس اللجنة (مع تنبيه عند التعذر).</li>
              <li>عدم تكرار نفس الزوج من المعلمين معاً في اللجان (مع تنبيه عند التعذر).</li>
              <li>الأولوية للأقل عدد مرات مراقبة فعلية، وفصل عدد مرات الاحتياط.</li>
              <li>إدراج جميع المعلمين غير المعينين في ذلك اليوم كاحتياطيين لليوم بالكامل.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
