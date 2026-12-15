import { NextRequest, NextResponse } from "next/server";
import { getTeacherStudentIds, isUuid, jsonError, requireTeacher, teacherTeachesStudent } from "@/lib/server/auth";

type TeacherReflectionRow = {
  id: string;
  student_id: string;
  prompt_id: string;
  response_text: string;
  teacher_feedback: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type StudentProfileRow = { user_id: string; first_name: string; last_name: string; lrn: string | null };

type Relation<T> = T[] | T | null;
type ReflectionPromptRow = {
  id: string;
  prompt: string;
  level_id: string | null;
  activity_id: string | null;
  levels: Relation<{ level_number: number; title: string }>;
  activities: Relation<{ title: string; activity_type: string }>;
};

const pickFirst = <T,>(value: Relation<T>) => (Array.isArray(value) ? value[0] ?? null : value);

const COLUMNS = "id, student_id, prompt_id, response_text, teacher_feedback, reviewed_by, reviewed_at, created_at";

export async function GET() {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const studentIds = await getTeacherStudentIds(admin, user.id);
  if (studentIds.length === 0) return NextResponse.json({ reflections: [] });

  const { data: reflections, error } = await admin
    .from("reflection_responses")
    .select(COLUMNS)
    .in("student_id", studentIds)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return jsonError(error.message, 500);

  const rows = (reflections ?? []) as TeacherReflectionRow[];
  const promptIds = [...new Set(rows.map((row) => row.prompt_id))];
  const answeringStudents = [...new Set(rows.map((row) => row.student_id))];

  const [{ data: profiles }, { data: prompts }] = await Promise.all([
    answeringStudents.length > 0
      ? admin.from("player_profiles").select("user_id, first_name, last_name, lrn").in("user_id", answeringStudents)
      : Promise.resolve({ data: [] as StudentProfileRow[] }),
    promptIds.length > 0
      ? admin
          .from("reflection_prompts")
          .select("id, prompt, level_id, activity_id, levels(level_number, title), activities(title, activity_type)")
          .in("id", promptIds)
      : Promise.resolve({ data: [] as ReflectionPromptRow[] }),
  ]);

  const profileMap = new Map(((profiles ?? []) as StudentProfileRow[]).map((profile) => [profile.user_id, profile]));
  const promptMap = new Map(((prompts ?? []) as ReflectionPromptRow[]).map((prompt) => [prompt.id, prompt]));

  const payload = rows.map((row) => {
    const profile = profileMap.get(row.student_id);
    const prompt = promptMap.get(row.prompt_id);
    const level = pickFirst(prompt?.levels ?? null);
    const activity = pickFirst(prompt?.activities ?? null);
    return {
      ...row,
      student_name: profile ? `${profile.first_name} ${profile.last_name}`.trim() : "Unknown Student",
      student_lrn: profile?.lrn ?? null,
      prompt_text: prompt?.prompt ?? "Unknown prompt",
      level_number: level?.level_number ?? null,
      level_title: level?.title ?? null,
      activity_title: activity?.title ?? null,
      activity_type: activity?.activity_type ?? null,
    };
  });

  return NextResponse.json({ reflections: payload });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const reflectionId = typeof body.reflectionId === "string" ? body.reflectionId.trim() : "";
  const teacherFeedback = typeof body.teacher_feedback === "string" ? body.teacher_feedback.trim().slice(0, 2000) : "";
  const reviewed = typeof body.reviewed === "boolean" ? body.reviewed : true;

  if (!isUuid(reflectionId)) return jsonError("reflectionId is required", 400);

  const { data: existing } = await admin.from("reflection_responses").select("id, student_id").eq("id", reflectionId).maybeSingle();
  if (!existing || !(await teacherTeachesStudent(admin, user.id, existing.student_id))) {
    return jsonError("Reflection not found", 404);
  }

  const { data, error } = await admin
    .from("reflection_responses")
    .update({
      teacher_feedback: teacherFeedback || null,
      reviewed_by: reviewed ? user.id : null,
      reviewed_at: reviewed ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", reflectionId)
    .select(COLUMNS)
    .maybeSingle();

  if (error) return jsonError(error.message, 400);
  if (!data) return jsonError("Reflection not found", 404);

  // "Peace Builder": awarded once, the first time a teacher reviews one of the student's reflections.
  if (reviewed) {
    const { data: badge } = await admin.from("badges").select("id, name").eq("code", "peace-builder").maybeSingle();
    if (badge) {
      const { error: badgeError } = await admin.from("user_rewards").insert({
        user_id: existing.student_id,
        badge_id: badge.id,
        reward_type: "badge",
        reason: `Badge earned: ${badge.name}`,
      });
      if (badgeError && badgeError.code !== "23505") console.error("Failed to grant badge", badgeError.message);
    }
  }

  return NextResponse.json({ reflection: data });
}
