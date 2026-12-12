import { NextRequest, NextResponse } from "next/server";
import { clearAllHalls, createOrUpdateHall, listHalls, removeHall } from "@/lib/data-access";

export async function GET() {
  try {
    return NextResponse.json({ halls: await listHalls() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في جلب القاعات" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, name, grade, capacity, notes } = body;
    if (!name || !grade) {
      return NextResponse.json(
        { error: "يرجى إدخال اسم اللجنة والصف الدراسي." },
        { status: 400 }
      );
    }
    const hall = await createOrUpdateHall({
      id,
      name,
      grade,
      capacity: capacity ? Number(capacity) : null,
      notes,
    });
    return NextResponse.json({ hall, halls: await listHalls() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حفظ بيانات القاعة" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const idParam = req.nextUrl.searchParams.get("id");
    const clearAll = req.nextUrl.searchParams.get("all");

    if (clearAll === "true") {
      await clearAllHalls();
      return NextResponse.json({ halls: [] });
    }

    if (!idParam) {
      return NextResponse.json({ error: "معرف القاعة مطلوب" }, { status: 400 });
    }
    await removeHall(Number(idParam));
    return NextResponse.json({ halls: await listHalls() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في حذف القاعة" },
      { status: 500 }
    );
  }
}
