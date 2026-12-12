import { NextRequest, NextResponse } from "next/server";
import {
  bulkUpsertExams,
  clearAllExams,
  createOrUpdateExam,
  listExams,
  removeExam,
} from "@/lib/data-access";

export async function GET() {
  try {
    return NextResponse.json({ exams: await listExams() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في جلب جدول الاختبارات" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (Array.isArray(body.rows)) {
      const result = await bulkUpsertExams(body.rows, Boolean(body.replaceAll));
      return NextResponse.json({ ...result, exams: await listExams() });
    }

    const { id, exam_date, day_name, period, grade, subject } = body;
    if (!exam_date || !grade || !subject) {
      return NextResponse.json(
        { error: "يرجى إدخال التاريخ والصف والمادة." },
        { status: 400 }
      );
    }

    const exam = await createOrUpdateExam({ id, exam_date, day_name, period, grade, subject });
    return NextResponse.json({ exam, exams: await listExams() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حفظ الاختبار" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const idParam = req.nextUrl.searchParams.get("id");
    const clearAll = req.nextUrl.searchParams.get("all");

    if (clearAll === "true") {
      await clearAllExams();
      return NextResponse.json({ exams: [] });
    }

    if (!idParam) {
      return NextResponse.json({ error: "معرف الاختبار مطلوب" }, { status: 400 });
    }
    await removeExam(Number(idParam));
    return NextResponse.json({ exams: await listExams() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حذف الاختبار" },
      { status: 500 }
    );
  }
}
