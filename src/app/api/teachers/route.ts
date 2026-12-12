import { NextRequest, NextResponse } from "next/server";
import {
  bulkUpsertTeachers,
  clearAllTeachers,
  createOrUpdateTeacher,
  listTeachers,
  removeTeacher,
} from "@/lib/data-access";

export async function GET() {
  try {
    const teachers = await listTeachers();
    return NextResponse.json({ teachers });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في جلب المعلمين" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (Array.isArray(body.rows)) {
      const result = await bulkUpsertTeachers(body.rows, Boolean(body.replaceAll));
      return NextResponse.json({
        ...result,
        teachers: await listTeachers(),
      });
    }

    const { id, civil_id, name, subject, nationality } = body;
    if (!civil_id || !name || !subject || !nationality) {
      return NextResponse.json(
        { error: "يرجى إدخال جميع الحقول المطلوبة: الرقم المدني، الاسم، المادة، الجنسية." },
        { status: 400 }
      );
    }

    const teacher = await createOrUpdateTeacher({ id, civil_id, name, subject, nationality });
    return NextResponse.json({ teacher, teachers: await listTeachers() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حفظ بيانات المعلم" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const idParam = req.nextUrl.searchParams.get("id");
    const clearAll = req.nextUrl.searchParams.get("all");

    if (clearAll === "true") {
      await clearAllTeachers();
      return NextResponse.json({ teachers: [] });
    }

    if (!idParam) {
      return NextResponse.json({ error: "معرف المعلم مطلوب" }, { status: 400 });
    }

    await removeTeacher(Number(idParam));
    return NextResponse.json({ teachers: await listTeachers() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حذف المعلم" },
      { status: 500 }
    );
  }
}
