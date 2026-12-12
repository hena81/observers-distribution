import { NextRequest, NextResponse } from "next/server";
import {
  addExclusionsBatch,
  listExclusions,
  listHalls,
  listTeachers,
  removeExclusion,
} from "@/lib/data-access";

export async function GET() {
  try {
    return NextResponse.json({
      exclusions: listExclusions(),
      teachers: listTeachers(),
      halls: listHalls(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في جلب الاستبعادات" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const teacherIds: number[] = Array.isArray(body.teacherIds)
      ? body.teacherIds.map(Number)
      : body.teacher_id
      ? [Number(body.teacher_id)]
      : [];
    const hallIds: number[] = Array.isArray(body.hallIds)
      ? body.hallIds.map(Number)
      : body.hall_id
      ? [Number(body.hall_id)]
      : [];

    if (teacherIds.length === 0 || hallIds.length === 0) {
      return NextResponse.json(
        { error: "يرجى اختيار معلم واحد على الأقل ولجنة واحدة على الأقل." },
        { status: 400 }
      );
    }

    const added = addExclusionsBatch(teacherIds, hallIds, body.reason);
    return NextResponse.json({ added, exclusions: listExclusions() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في إضافة الاستبعاد" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const idParam = req.nextUrl.searchParams.get("id");
    if (!idParam) {
      return NextResponse.json({ error: "معرف الاستبعاد مطلوب" }, { status: 400 });
    }
    removeExclusion(Number(idParam));
    return NextResponse.json({ exclusions: listExclusions() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حذف الاستبعاد" },
      { status: 500 }
    );
  }
}
