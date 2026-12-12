import { NextRequest, NextResponse } from "next/server";
import {
  executeAutoDistribution,
  getTeacherStatistics,
  listAssignments,
  listExclusions,
  listReserves,
  listTeachers,
  updateAssignmentManually,
} from "@/lib/data-access";

export async function GET() {
  try {
    return NextResponse.json({
      assignments: listAssignments(),
      reserves: listReserves(),
      teachers: listTeachers(),
      exclusions: listExclusions(),
      stats: getTeacherStatistics(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في جلب بيانات التوزيع" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const targetDate = body.targetDate ? String(body.targetDate) : undefined;
    const result = executeAutoDistribution(targetDate);
    return NextResponse.json({
      ...result,
      stats: getTeacherStatistics(),
      teachers: listTeachers(),
      exclusions: listExclusions(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ أثناء تشغيل التوزيع التلقائي" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const assignmentId = Number(body.assignmentId);
    const teacher1Id =
      body.teacher1Id === null || body.teacher1Id === undefined || body.teacher1Id === ""
        ? null
        : Number(body.teacher1Id);
    const teacher2Id =
      body.teacher2Id === null || body.teacher2Id === undefined || body.teacher2Id === ""
        ? null
        : Number(body.teacher2Id);

    if (!assignmentId) {
      return NextResponse.json({ error: "معرف التوزيع مطلوب" }, { status: 400 });
    }

    const updated = updateAssignmentManually(assignmentId, teacher1Id, teacher2Id);
    return NextResponse.json({
      ...updated,
      stats: getTeacherStatistics(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في تعديل التوزيع" },
      { status: 400 }
    );
  }
}
