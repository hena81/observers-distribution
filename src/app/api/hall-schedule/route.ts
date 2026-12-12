import { NextRequest, NextResponse } from "next/server";
import {
  listExams,
  listHalls,
  listHallSchedules,
  upsertHallSchedulesBatch,
} from "@/lib/data-access";

export async function GET() {
  try {
    return NextResponse.json({
      halls: listHalls(),
      exams: listExams(),
      hallSchedules: listHallSchedules(),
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
    upsertHallSchedulesBatch(body.items);
    return NextResponse.json({ hallSchedules: listHallSchedules() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في تحديث جدول القاعات" },
      { status: 400 }
    );
  }
}
