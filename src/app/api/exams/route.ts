import { NextRequest, NextResponse } from "next/server";
import {
  bulkUpsertExams,
  createOrUpdateExam,
  listExams,
  removeExam,
} from "@/lib/data-access";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    return NextResponse.json({ exams: listExams() });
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
      const result = bulkUpsertExams(body.rows, Boolean(body.replaceAll));
      return NextResponse.json({ ...result, exams: listExams() });
    }

    const { id, exam_date, day_name, period, grade, subject } = body;
    if (!exam_date || !grade || !subject) {
      return NextResponse.json(
        { error: "يرجى إدخال التاريخ والصف والمادة." },
        { status: 400 }
      );
    }

    const exam = createOrUpdateExam({ id, exam_date, day_name, period, grade, subject });
    return NextResponse.json({ exam, exams: listExams() });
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
      getDb().prepare("DELETE FROM exams").run();
      return NextResponse.json({ exams: [] });
    }

    if (!idParam) {
      return NextResponse.json({ error: "معرف الاختبار مطلوب" }, { status: 400 });
    }
    removeExam(Number(idParam));
    return NextResponse.json({ exams: listExams() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حذف الاختبار" },
      { status: 500 }
    );
  }
}
