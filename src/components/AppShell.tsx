"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  DoorOpen,
  CalendarDays,
  CalendarCheck,
  ShieldBan,
  Shuffle,
  FileSpreadsheet,
  Menu,
  X,
  ClipboardCheck,
  LogOut,
  UserCheck,
  KeyRound,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
  { href: "/teachers", label: "المعلمون (Excel)", icon: Users },
  { href: "/halls", label: "إنشاء القاعات", icon: DoorOpen },
  { href: "/exams", label: "جدول الاختبارات", icon: CalendarDays },
  { href: "/hall-schedule", label: "جدول القاعات", icon: CalendarCheck },
  { href: "/exclusions", label: "استبعاد من لجان", icon: ShieldBan },
  { href: "/distribution", label: "التوزيع والاحتياط", icon: Shuffle },
  { href: "/reports", label: "التقارير والطباعة", icon: FileSpreadsheet },
  { href: "/change-password", label: "تغيير كلمة المرور", icon: KeyRound },
];

interface CurrentUser {
  id: number;
  username: string;
  displayName: string;
  role: string;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const isAuthPage = pathname === "/login";

  useEffect(() => {
    if (isAuthPage) return;
    let cancelled = false;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.user) {
          setUser(data.user);
        }
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthPage, pathname]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  if (isAuthPage) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f5f7fb] text-slate-900">
      {/* Mobile Header */}
      <header className="no-print lg:hidden flex items-center justify-between bg-[#0f2942] text-white px-4 py-3 shadow-md">
        <div className="flex items-center gap-2.5">
          <ClipboardCheck className="w-6 h-6 text-sky-300" />
          <span className="font-bold text-base">توزيع لجان الاختبارات</span>
        </div>
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-1.5 rounded-lg hover:bg-white/10"
          aria-label="القائمة"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 right-0 z-40 w-64 bg-[#0f2942] text-white flex flex-col shadow-xl transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="hidden lg:flex items-center gap-3 px-5 py-5 border-b border-white/10">
          <div className="p-2 rounded-xl bg-sky-500/20 text-sky-300">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight">نظام توزيع اللجان</h1>
            <p className="text-xs text-slate-300 mt-0.5">إدارة المراقبة والاحتياط</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-sky-500 text-white shadow-sm"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 text-xs text-slate-300">
          {user && (
            <div className="flex items-center justify-between gap-2 bg-white/5 px-3 py-2 rounded-xl">
              <div className="flex items-center gap-2 min-w-0">
                <UserCheck className="w-4 h-4 text-sky-300 shrink-0" />
                <div className="truncate">
                  <p className="font-semibold text-white truncate">{user.displayName}</p>
                  <p className="text-[11px] text-slate-400 truncate">@{user.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="تسجيل الخروج"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-medium transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            </div>
          )}
          <div>
            <p className="font-medium text-slate-200">الحفظ المحلي مفعّل</p>
            <p className="mt-0.5 opacity-80">قاعدة بيانات SQLite محلية</p>
          </div>
        </div>
      </aside>

      {/* Backdrop for mobile */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Main content */}
      <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8 print:p-0">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
