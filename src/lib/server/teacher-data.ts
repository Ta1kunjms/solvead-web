import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** ISO timestamp for `days` days before now (kept out of components so render stays pure). */
export const daysAgoIso = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

export type PendingApproval = {
  studentId: string;
  studentName: string;
  lrn: string | null;
  levelNumber: number;
  bestScore: number | null;
  completedAt: string | null;
};

/**
 * Levels completed by the teacher's students that are waiting for review, oldest first.
 * Uses the caller's (teacher's) client: RLS (teaches_student) limits rows to their own students.
 */
export async function loadPendingApprovals(supabase: SupabaseClient, limit = 200): Promise<PendingApproval[]> {
  const { data: rows, error } = await supabase
    .from("level_progress")
    .select("user_id, level_number, best_score, updated_at")
    .eq("completed", true)
    .eq("approval_status", "pending")
    .order("updated_at", { ascending: true })
    .limit(limit);

  if (error || !rows || rows.length === 0) return [];

  const ids = Array.from(new Set(rows.map((row) => row.user_id as string)));
  const { data: profiles } = await supabase.from("player_profiles").select("user_id, first_name, last_name, lrn").in("user_id", ids);
  const byId = new Map(
    ((profiles ?? []) as Array<{ user_id: string; first_name: string; last_name: string; lrn: string | null }>).map((profile) => [
      profile.user_id,
      profile,
    ]),
  );

  return rows.map((row) => {
    const profile = byId.get(row.user_id as string);
    return {
      studentId: row.user_id as string,
      studentName: profile ? `${profile.first_name} ${profile.last_name}`.trim() : "Unknown student",
      lrn: profile?.lrn ?? null,
      levelNumber: row.level_number as number,
      bestScore: (row.best_score as number | null) ?? null,
      completedAt: (row.updated_at as string | null) ?? null,
    };
  });
}
