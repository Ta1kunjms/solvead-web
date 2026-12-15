import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MAX_LEVEL,
  POINTS_PER_ACTIVITY,
  isLevelAccessible,
  mergeBestScore,
} from "@/lib/progression-rules";

/**
 * Server-side progression service. Every function takes the SERVICE-ROLE client
 * and must only be called after the caller has been authorized.
 * The rules are documented in src/lib/progression-rules.ts.
 */

const UNIQUE_VIOLATION = "23505";

type ProgressRow = {
  level_number: number;
  unlocked: boolean;
  completed: boolean;
  approval_status: string | null;
  approval_at: string | null;
  best_score: number | null;
};

export type ActivityContext = {
  id: string;
  level_id: string;
  level_number: number;
  activity_type: string | null;
  output_type: string | null;
  passing_score: number | null;
  is_published: boolean;
};

/** Loads a published activity with its level number. Returns null when missing/unpublished. */
export async function loadPublishedActivity(admin: SupabaseClient, activityId: string): Promise<ActivityContext | null> {
  const { data } = await admin
    .from("activities")
    .select("id, level_id, activity_type, output_type, passing_score, is_published, levels!inner(level_number)")
    .eq("id", activityId)
    .maybeSingle();

  if (!data || !data.is_published) return null;
  const levelRef = (data as { levels?: { level_number: number } | { level_number: number }[] }).levels;
  const level = Array.isArray(levelRef) ? levelRef[0] : levelRef;
  if (!level) return null;

  return {
    id: data.id,
    level_id: data.level_id,
    level_number: level.level_number,
    activity_type: data.activity_type,
    output_type: data.output_type,
    passing_score: data.passing_score,
    is_published: data.is_published,
  };
}

export async function getProgressRow(admin: SupabaseClient, userId: string, levelNumber: number): Promise<ProgressRow | null> {
  const { data } = await admin
    .from("level_progress")
    .select("level_number, unlocked, completed, approval_status, approval_at, best_score")
    .eq("user_id", userId)
    .eq("level_number", levelNumber)
    .maybeSingle();
  return (data as ProgressRow | null) ?? null;
}

export async function canAccessLevel(admin: SupabaseClient, userId: string, levelNumber: number) {
  const row = await getProgressRow(admin, userId, levelNumber);
  return isLevelAccessible(levelNumber, row);
}

/** Inserts a reward row once; duplicate inserts (unique index) are treated as success. */
async function grantRewardOnce(admin: SupabaseClient, row: Record<string, unknown>) {
  const { error } = await admin.from("user_rewards").insert(row);
  if (error && error.code !== UNIQUE_VIOLATION) {
    console.error("Failed to grant reward", { reward_type: row.reward_type, error: error.message });
  }
}

async function grantBadgeOnce(admin: SupabaseClient, userId: string, badgeCode: string, levelId: string | null) {
  const { data: badge } = await admin.from("badges").select("id, name").eq("code", badgeCode).maybeSingle();
  if (!badge) return;
  await grantRewardOnce(admin, {
    user_id: userId,
    level_id: levelId,
    badge_id: badge.id,
    reward_type: "badge",
    reason: `Badge earned: ${badge.name}`,
  });
}

/** Teacher IDs for every class the student is actively enrolled in. */
async function getStudentTeacherIds(admin: SupabaseClient, studentId: string): Promise<string[]> {
  const { data } = await admin
    .from("class_students")
    .select("classes!inner(teacher_id)")
    .eq("student_id", studentId)
    .eq("is_active", true);

  const ids = new Set<string>();
  for (const row of (data ?? []) as Array<{ classes?: { teacher_id?: string } | { teacher_id?: string }[] }>) {
    const ref = Array.isArray(row.classes) ? row.classes[0] : row.classes;
    if (ref?.teacher_id) ids.add(ref.teacher_id);
  }
  return Array.from(ids);
}

export async function notifyTeachers(
  admin: SupabaseClient,
  params: { studentId: string; levelId: string | null; type: string; message: string; dedupeUnread?: boolean },
) {
  try {
    const teacherIds = await getStudentTeacherIds(admin, params.studentId);
    if (teacherIds.length === 0) return;

    let targets = teacherIds;
    if (params.dedupeUnread) {
      let query = admin
        .from("teacher_notifications")
        .select("teacher_id")
        .eq("student_id", params.studentId)
        .eq("type", params.type)
        .eq("is_read", false)
        .in("teacher_id", teacherIds);
      query = params.levelId ? query.eq("level_id", params.levelId) : query.is("level_id", null);
      const { data: existing } = await query;
      const already = new Set(((existing ?? []) as Array<{ teacher_id: string }>).map((row) => row.teacher_id));
      targets = teacherIds.filter((id) => !already.has(id));
    }
    if (targets.length === 0) return;

    const { error } = await admin.from("teacher_notifications").insert(
      targets.map((teacherId) => ({
        teacher_id: teacherId,
        student_id: params.studentId,
        level_id: params.levelId,
        type: params.type,
        message: params.message,
        is_read: false,
      })),
    );
    if (error) console.error("Failed to insert teacher notification", error.message);
  } catch (error) {
    console.error("Failed to notify teachers", error);
  }
}

/**
 * Applies the consequences of a passing attempt: points (once per activity),
 * the first-clear badge, and level completion.
 */
export async function applyPassedActivity(
  admin: SupabaseClient,
  params: { userId: string; activity: ActivityContext; scorePercent: number | null; isUngraded: boolean },
) {
  const { userId, activity, scorePercent, isUngraded } = params;

  if (!isUngraded) {
    await grantRewardOnce(admin, {
      user_id: userId,
      level_id: activity.level_id,
      activity_id: activity.id,
      reward_type: "points",
      points: POINTS_PER_ACTIVITY,
      reason: "Completed activity",
    });
    await grantBadgeOnce(admin, userId, "first-clear", activity.level_id);
  }

  await evaluateLevelCompletion(admin, {
    userId,
    levelId: activity.level_id,
    levelNumber: activity.level_number,
    scorePercent: isUngraded ? null : scorePercent,
  });
}

/**
 * Marks the level completed (approval 'pending') once every published, required
 * activity has a passing attempt. Never touches any other level.
 */
export async function evaluateLevelCompletion(
  admin: SupabaseClient,
  params: { userId: string; levelId: string; levelNumber: number; scorePercent: number | null },
): Promise<{ completed: boolean; newlyCompleted: boolean }> {
  const { userId, levelId, levelNumber, scorePercent } = params;

  const { data: required } = await admin
    .from("activities")
    .select("id")
    .eq("level_id", levelId)
    .eq("is_required", true)
    .eq("is_published", true);

  const requiredIds = ((required ?? []) as Array<{ id: string }>).map((row) => row.id);
  const current = await getProgressRow(admin, userId, levelNumber);
  const bestScore = mergeBestScore(current?.best_score ?? null, scorePercent);
  const now = new Date().toISOString();

  let allPassed = false;
  if (requiredIds.length > 0) {
    let passedQuery = admin
      .from("activity_attempts")
      .select("activity_id")
      .eq("student_id", userId)
      .eq("passed", true)
      .in("activity_id", requiredIds);
    // After a denial the student must redo the level: only newer passes count.
    if (current?.approval_status === "denied" && current.approval_at) {
      passedQuery = passedQuery.gt("submitted_at", current.approval_at);
    }
    const { data: passedRows } = await passedQuery;
    const passedIds = new Set(((passedRows ?? []) as Array<{ activity_id: string }>).map((row) => row.activity_id));
    allPassed = requiredIds.every((id) => passedIds.has(id));
  }

  const alreadyCompleted =
    current?.completed === true && (current.approval_status === "pending" || current.approval_status === "approved");

  if (!allPassed || alreadyCompleted) {
    if (current && bestScore !== current.best_score) {
      await admin
        .from("level_progress")
        .update({ best_score: bestScore, updated_at: now })
        .eq("user_id", userId)
        .eq("level_number", levelNumber);
    }
    return { completed: alreadyCompleted, newlyCompleted: false };
  }

  // First completion, or a redo after a denial: submit for teacher review.
  const payload = {
    completed: true,
    unlocked: true,
    approval_status: "pending",
    approval_by: null,
    approval_at: null,
    best_score: bestScore,
    updated_at: now,
  };

  if (current) {
    await admin.from("level_progress").update(payload).eq("user_id", userId).eq("level_number", levelNumber);
  } else {
    await admin.from("level_progress").insert({ user_id: userId, level_number: levelNumber, ...payload });
  }

  await notifyTeachers(admin, {
    studentId: userId,
    levelId,
    type: "level_pending_approval",
    message: `Student completed Level ${levelNumber} and is awaiting your approval to proceed.`,
    dedupeUnread: true,
  });

  return { completed: true, newlyCompleted: true };
}

async function markLevelNotificationsRead(admin: SupabaseClient, teacherId: string, studentId: string, levelNumber: number) {
  const { data: level } = await admin.from("levels").select("id").eq("level_number", levelNumber).maybeSingle();
  if (!level) return;
  await admin
    .from("teacher_notifications")
    .update({ is_read: true })
    .eq("teacher_id", teacherId)
    .eq("student_id", studentId)
    .eq("level_id", level.id)
    .eq("type", "level_pending_approval")
    .eq("is_read", false);
}

/** Did the student pass every attempted activity of this level without ever failing? */
async function passedLevelOnFirstTry(admin: SupabaseClient, studentId: string, levelId: string) {
  const { data: activities } = await admin.from("activities").select("id").eq("level_id", levelId);
  const ids = ((activities ?? []) as Array<{ id: string }>).map((row) => row.id);
  if (ids.length === 0) return false;
  const { data: failed } = await admin
    .from("activity_attempts")
    .select("id")
    .eq("student_id", studentId)
    .eq("passed", false)
    .in("activity_id", ids)
    .limit(1);
  return !failed || failed.length === 0;
}

/**
 * Teacher approves level N: N becomes approved, N+1 is unlocked, one star is
 * awarded for N. Teachers may approve a level the student has not completed
 * (manual "Proceed" override); the star is still awarded once.
 */
export async function approveLevel(
  admin: SupabaseClient,
  params: { teacherId: string; studentId: string; levelNumber: number; note: string | null },
) {
  const { teacherId, studentId, levelNumber, note } = params;
  const now = new Date().toISOString();

  const { data: level } = await admin.from("levels").select("id").eq("level_number", levelNumber).maybeSingle();
  const current = await getProgressRow(admin, studentId, levelNumber);

  const updates = {
    unlocked: true,
    approval_status: "approved",
    approval_by: teacherId,
    approval_at: now,
    approval_note: note,
    updated_at: now,
  };

  const { error } = current
    ? await admin.from("level_progress").update(updates).eq("user_id", studentId).eq("level_number", levelNumber)
    : await admin.from("level_progress").insert({ user_id: studentId, level_number: levelNumber, ...updates });
  if (error) return { ok: false as const, error: error.message };

  if (levelNumber < MAX_LEVEL) {
    const next = await getProgressRow(admin, studentId, levelNumber + 1);
    const { error: nextError } = next
      ? await admin
          .from("level_progress")
          .update({ unlocked: true, updated_at: now })
          .eq("user_id", studentId)
          .eq("level_number", levelNumber + 1)
      : await admin.from("level_progress").insert({
          user_id: studentId,
          level_number: levelNumber + 1,
          unlocked: true,
          approval_status: "pending",
        });
    if (nextError) return { ok: false as const, error: nextError.message };
  }

  if (level?.id) {
    await grantRewardOnce(admin, {
      user_id: studentId,
      level_id: level.id,
      reward_type: "star",
      stars: 1,
      reason:
        levelNumber < MAX_LEVEL ? `Level ${levelNumber} approved: unlocked Level ${levelNumber + 1}` : `Completed Level ${levelNumber}`,
    });
    if (await passedLevelOnFirstTry(admin, studentId, level.id)) {
      await grantBadgeOnce(admin, studentId, "geometry-solver", level.id);
    }
  }

  await markLevelNotificationsRead(admin, teacherId, studentId, levelNumber);
  return { ok: true as const };
}

/**
 * Teacher denies level N: the student must redo it. The level stays unlocked,
 * completion is reset, and later levels are not touched.
 */
export async function denyLevel(
  admin: SupabaseClient,
  params: { teacherId: string; studentId: string; levelNumber: number; note: string | null },
) {
  const { teacherId, studentId, levelNumber, note } = params;
  const now = new Date().toISOString();
  const current = await getProgressRow(admin, studentId, levelNumber);
  if (!current) return { ok: false as const, error: "No progress for that level" };

  const { error } = await admin
    .from("level_progress")
    .update({
      approval_status: "denied",
      completed: false,
      unlocked: true,
      approval_by: teacherId,
      approval_at: now,
      approval_note: note,
      updated_at: now,
    })
    .eq("user_id", studentId)
    .eq("level_number", levelNumber);
  if (error) return { ok: false as const, error: error.message };

  await markLevelNotificationsRead(admin, teacherId, studentId, levelNumber);
  return { ok: true as const };
}
