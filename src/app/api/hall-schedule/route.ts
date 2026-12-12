import { NextRequest, NextResponse } from "next/server";
import {
  listExams,
  listHalls,
  listHallSchedules,
  upsertHallSchedulesBatch,
} from "@/lib/data-access";

export async function GET() {
  try {
    const [halls, exams, hallSchedules] = await Promise.all([
      listHalls(),
      listExams(),
      listHallSchedules(),
    ]);
    return NextResponse.json({
      halls,
      exams,
      hallSchedules,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في جلب جدول القاعات" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!Array.isArray(body.items)) {
      return NextResponse.json({ error: "صيغة البيانات غير صحيحة" }, { status: 400 });
    }
    await upsertHallSchedulesBatch(body.items);
    return NextResponse.json({ hallSchedules: await listHallSchedules() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في تحديث جدول القاعات" },
      { status: 400 }
    );
  }
}
