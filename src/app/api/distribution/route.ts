import { NextRequest, NextResponse } from "next/server";
import {
  clearAllDistribution,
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
    const [assignments, reserves, teachers, exclusions, stats] = await Promise.all([
      listAssignments(),
      listReserves(),
      listTeachers(),
      listExclusions(),
      getTeacherStatistics(),
    ]);
    return NextResponse.json({
      assignments,
      reserves,
      teachers,
      exclusions,
      stats,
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
    const result = await executeAutoDistribution(targetDate);
    const [stats, teachers, exclusions] = await Promise.all([
      getTeacherStatistics(),
      listTeachers(),
      listExclusions(),
    ]);
    return NextResponse.json({
      ...result,
      stats,
      teachers,
      exclusions,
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

    const updated = await updateAssignmentManually(assignmentId, teacher1Id, teacher2Id);
    return NextResponse.json({
      ...updated,
      stats: await getTeacherStatistics(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في تعديل التوزيع" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const clearAll = req.nextUrl.searchParams.get("all");
    if (clearAll !== "true") {
      return NextResponse.json({ error: "معامل الحذف غير صالح" }, { status: 400 });
    }

    await clearAllDistribution();
    return NextResponse.json({
      assignments: [],
      reserves: [],
      stats: await getTeacherStatistics(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حذف التوزيعات" },
      { status: 500 }
    );
  }
}
