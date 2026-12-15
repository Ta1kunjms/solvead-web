import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getTeacherStudentIds, jsonError, requireUser } from "@/lib/server/auth";
import { abbreviateName } from "@/lib/progression-rules";

type LeaderboardRow = {
  rank: number;
  student_id: string;
  student_name: string;
  profile_icon: string | null;
  total_points: number;
  total_stars: number;
  levels_completed: number;
  average_score: number;
  total_time_seconds: number;
};

/** Classmates: every student actively enrolled in any class the student belongs to. */
async function getClassmateIds(admin: SupabaseClient, studentId: string): Promise<string[]> {
  const { data: memberships } = await admin
    .from("class_students")
    .select("class_id")
    .eq("student_id", studentId)
    .eq("is_active", true);
  const classIds = ((memberships ?? []) as Array<{ class_id: string }>).map((row) => row.class_id);
  if (classIds.length === 0) return [studentId];

  const { data: rows } = await admin.from("class_students").select("student_id").eq("is_active", true).in("class_id", classIds);
  return Array.from(new Set([studentId, ...((rows ?? []) as Array<{ student_id: string }>).map((row) => row.student_id)]));
}

/**
 * Class-scoped leaderboard. Students see their classmates with abbreviated
 * names ("Juan D."); teachers see their own students with full names.
 */
export async function GET(request: Request) {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx.response;

  const admin = getSupabaseAdmin();
  if (!admin) return jsonError("Server is missing SUPABASE_SERVICE_ROLE_KEY", 500);

  const isTeacher = ctx.role === "teacher";
  const studentIds = isTeacher ? await getTeacherStudentIds(admin, ctx.user.id) : await getClassmateIds(admin, ctx.user.id);
  if (studentIds.length === 0) return NextResponse.json({ rows: [] });

  const wantAll = new URL(request.url).searchParams.get("all") === "true";
  const ids = studentIds.slice(0, 2000);

  const [{ data: profiles }, { data: rewards }, { data: progress }] = await Promise.all([
    admin.from("player_profiles").select("user_id, first_name, last_name, profile_icon").in("user_id", ids),
    admin.from("user_rewards").select("user_id, reward_type, points, stars").in("user_id", ids).range(0, 50_000),
    admin
      .from("level_progress")
      .select("user_id, completed, best_score, best_time_seconds")
      .in("user_id", ids)
      .eq("completed", true)
      .range(0, 50_000),
  ]);

  const totals = new Map<string, { points: number; stars: number; levels: number; scoreSum: number; time: number }>();
  const bucket = (id: string) => {
    let entry = totals.get(id);
    if (!entry) {
      entry = { points: 0, stars: 0, levels: 0, scoreSum: 0, time: 0 };
      totals.set(id, entry);
    }
    return entry;
  };

  for (const row of (rewards ?? []) as Array<{ user_id: string; reward_type: string; points: number | null; stars: number | null }>) {
    const entry = bucket(row.user_id);
    if (row.reward_type === "points") entry.points += row.points ?? 0;
    if (row.reward_type === "star") entry.stars += row.stars ?? 0;
  }
  for (const row of (progress ?? []) as Array<{ user_id: string; best_score: number | null; best_time_seconds: number | null }>) {
    const entry = bucket(row.user_id);
    entry.levels += 1;
    entry.scoreSum += row.best_score ?? 0;
    entry.time += row.best_time_seconds ?? 0;
  }

  const rows = ((profiles ?? []) as Array<{ user_id: string; first_name: string; last_name: string; profile_icon: string | null }>)
    .map((profile) => {
      const entry = totals.get(profile.user_id) ?? { points: 0, stars: 0, levels: 0, scoreSum: 0, time: 0 };
      const isSelf = profile.user_id === ctx.user.id;
      return {
        student_id: profile.user_id,
        student_name:
          isTeacher || isSelf ? `${profile.first_name} ${profile.last_name}`.trim() : abbreviateName(profile.first_name, profile.last_name),
        profile_icon: profile.profile_icon,
        total_points: entry.points,
        total_stars: entry.stars,
        levels_completed: entry.levels,
        average_score: entry.levels > 0 ? Math.round(entry.scoreSum / entry.levels) : 0,
        total_time_seconds: entry.time,
      };
    })
    .sort(
      (a, b) =>
        b.total_points - a.total_points ||
        b.total_stars - a.total_stars ||
        b.levels_completed - a.levels_completed ||
        b.average_score - a.average_score ||
        a.total_time_seconds - b.total_time_seconds ||
        a.student_name.localeCompare(b.student_name),
    )
    .slice(0, wantAll ? 1000 : 10)
    .map((row, index): LeaderboardRow => ({ ...row, rank: index + 1 }));

  return NextResponse.json({ rows });
}
