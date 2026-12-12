import { NextResponse } from "next/server";
import {
  addExclusionIfMissing,
  bulkUpsertExams,
  bulkUpsertTeachers,
  createOrUpdateHall,
  listExams,
  listExclusions,
  listHalls,
  listTeachers,
} from "@/lib/data-access";

export async function POST() {
  try {
    const [existingTeachers, existingHalls, existingExams] = await Promise.all([
      listTeachers(),
      listHalls(),
      listExams(),
    ]);

    if (
      existingTeachers.length > 0 ||
      existingHalls.length > 0 ||
      existingExams.length > 0
    ) {
      return NextResponse.json(
        { error: "يوجد بيانات مسجلة بالفعل. امسح البيانات أولاً إذا أردت تحميل بيانات تجريبية." },
        { status: 400 }
      );
    }

    await bulkUpsertTeachers([
      { civil_id: "285010101001", name: "أحمد محمد العتيبي", subject: "الرياضيات", nationality: "كويتي" },
      { civil_id: "286020201002", name: "خالد عبدالله المطيري", subject: "اللغة العربية", nationality: "كويتي" },
      { civil_id: "287030301003", name: "محمود السيد حسن", subject: "الرياضيات", nationality: "مصري" },
      { civil_id: "288040401004", name: "طارق إبراهيم علي", subject: "الفيزياء", nationality: "مصري" },
      { civil_id: "289050501005", name: "فهد سالم الدوسري", subject: "اللغة الإنجليزية", nationality: "كويتي" },
      { civil_id: "290060601006", name: "عمر يوسف الخطيب", subject: "الكيمياء", nationality: "أردني" },
      { civil_id: "291070701007", name: "سعد ناصر الشمري", subject: "التربية الإسلامية", nationality: "كويتي" },
      { civil_id: "292080801008", name: "ياسر عبدالحميد محمود", subject: "الأحياء", nationality: "مصري" },
      { civil_id: "293090901009", name: "باسم عادل منصور", subject: "اللغة الإنجليزية", nationality: "سوري" },
      { civil_id: "294101001010", name: "ناصر حمد الرشيدي", subject: "الاجتماعيات", nationality: "كويتي" },
      { civil_id: "295111101011", name: "وائل فتحي عبدربه", subject: "اللغة العربية", nationality: "مصري" },
      { civil_id: "296121201012", name: "حسام الدين مصطفى", subject: "الفيزياء", nationality: "مصري" },
    ]);

    const h1 = await createOrUpdateHall({ name: "لجنة 1", grade: "العاشر", capacity: 24, notes: "الدور الأرضي" });
    await createOrUpdateHall({ name: "لجنة 2", grade: "العاشر", capacity: 24, notes: "الدور الأرضي" });
    await createOrUpdateHall({ name: "لجنة 3", grade: "الحادي عشر", capacity: 25, notes: "الدور الأول" });
    await createOrUpdateHall({ name: "لجنة 4", grade: "الثاني عشر", capacity: 25, notes: "الدور الثاني" });

    await bulkUpsertExams([
      { exam_date: "2026-12-13", day_name: "الأحد", period: "الفترة الأولى", grade: "العاشر", subject: "الرياضيات" },
      { exam_date: "2026-12-13", day_name: "الأحد", period: "الفترة الأولى", grade: "الحادي عشر", subject: "اللغة العربية" },
      { exam_date: "2026-12-13", day_name: "الأحد", period: "الفترة الأولى", grade: "الثاني عشر", subject: "الفيزياء" },
      { exam_date: "2026-12-14", day_name: "الاثنين", period: "الفترة الأولى", grade: "العاشر", subject: "اللغة العربية" },
      { exam_date: "2026-12-14", day_name: "الاثنين", period: "الفترة الأولى", grade: "الحادي عشر", subject: "الرياضيات" },
      { exam_date: "2026-12-14", day_name: "الاثنين", period: "الفترة الأولى", grade: "الثاني عشر", subject: "اللغة الإنجليزية" },
      { exam_date: "2026-12-15", day_name: "الثلاثاء", period: "الفترة الأولى", grade: "العاشر", subject: "الكيمياء" },
      { exam_date: "2026-12-15", day_name: "الثلاثاء", period: "الفترة الأولى", grade: "الحادي عشر", subject: "الفيزياء" },
      { exam_date: "2026-12-15", day_name: "الثلاثاء", period: "الفترة الأولى", grade: "الثاني عشر", subject: "التربية الإسلامية" },
    ]);

    const teachers = await listTeachers();
    if (teachers.length > 0) {
      await addExclusionIfMissing(teachers[0].id, h1.id, "مثال: قرابة طالب باللجنة");
    }

    const [halls, exams, exclusions] = await Promise.all([
      listHalls(),
      listExams(),
      listExclusions(),
    ]);

    return NextResponse.json({
      ok: true,
      teachers: teachers.length,
      halls: halls.length,
      exams: exams.length,
      exclusions: exclusions.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ في تحميل البيانات التجريبية" },
      { status: 500 }
    );
  }
}
