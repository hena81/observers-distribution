export interface Teacher {
  id: number;
  civil_id: string;
  name: string;
  subject: string;
  nationality: string;
  created_at?: string;
}

export interface Hall {
  id: number;
  name: string;
  grade: string;
  capacity: number | null;
  notes: string | null;
  created_at?: string;
}

export interface Exam {
  id: number;
  exam_date: string; // YYYY-MM-DD
  day_name: string;
  period: string;
  grade: string;
  subject: string;
  created_at?: string;
}

export interface HallSchedule {
  id: number;
  hall_id: number;
  exam_date: string;
  period: string;
  is_active: number; // 1 or 0
}

export interface Exclusion {
  id: number;
  teacher_id: number;
  hall_id: number;
  reason: string | null;
  teacher_name?: string;
  teacher_civil_id?: string;
  teacher_subject?: string;
  hall_name?: string;
  hall_grade?: string;
}

export interface AssignmentWarning {
  code:
    | "NATIONALITY_KUWAITI"
    | "PAIR_REPEATED"
    | "SHORTAGE"
    | "EXCLUDED"
    | "SAME_SUBJECT"
    | "SAME_HALL_REPEAT"
    | "SAME_DATE_REPEAT"
    | "SAME_TEACHER";
  severity: "warning" | "error";
  message: string;
}

export interface Assignment {
  id: number;
  exam_date: string;
  day_name: string;
  period: string;
  hall_id: number;
  hall_name?: string;
  hall_grade?: string;
  subject: string;
  teacher1_id: number | null;
  teacher2_id: number | null;
  teacher1_name?: string;
  teacher1_civil_id?: string;
  teacher1_subject?: string;
  teacher1_nationality?: string;
  teacher2_name?: string;
  teacher2_civil_id?: string;
  teacher2_subject?: string;
  teacher2_nationality?: string;
  warnings: AssignmentWarning[];
  is_manual: number;
  updated_at?: string;
}

export interface Reserve {
  id: number;
  exam_date: string;
  day_name: string;
  teacher_id: number;
  teacher_name?: string;
  teacher_civil_id?: string;
  teacher_subject?: string;
  teacher_nationality?: string;
}

export interface TeacherStats {
  teacher_id: number;
  civil_id: string;
  name: string;
  subject: string;
  nationality: string;
  proctor_count: number;
  reserve_count: number;
  halls_assigned: string[];
  dates_assigned: string[];
}
