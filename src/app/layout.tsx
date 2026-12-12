import type { Metadata } from "next";
import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata: Metadata = {
  title: "نظام توزيع المعلمين على قاعات الاختبارات",
  description: "تطبيق متكامل لتوزيع المعلمين على لجان الاختبارات وإدارة الاحتياط وفق الشروط التنظيمية",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
