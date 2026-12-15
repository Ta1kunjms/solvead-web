import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual, createHash } from "crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { jsonError, requireUser } from "@/lib/server/auth";

/**
 * Promotes the signed-in account to teacher when it presents the secret
 * TEACHER_SIGNUP_CODE (server env). Without that env var, teacher sign-up is
 * disabled and teachers must be promoted manually in SQL:
 *   update public.app_user_roles set role = 'teacher' where user_id = '<uuid>';
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const attempts = new Map<string, { count: number; resetAt: number }>();

function rateLimited(userId: string) {
  const now = Date.now();
  const entry = attempts.get(userId);
  if (!entry || entry.resetAt < now) {
    attempts.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_ATTEMPTS;
}

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: NextRequest) {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx.response;
  const { user } = ctx;

  if (ctx.role === "teacher") return NextResponse.json({ role: "teacher" });

  const expected = process.env.TEACHER_SIGNUP_CODE?.trim();
  if (!expected) {
    return jsonError("Teacher sign-up is disabled. Ask the administrator to create your teacher account.", 403);
  }

  if (rateLimited(user.id)) return jsonError("Too many attempts. Try again in a few minutes.", 429);

  const body = (await request.json().catch(() => ({}))) as { code?: unknown; first_name?: unknown; last_name?: unknown };
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!code || !timingSafeEqual(digest(code), digest(expected))) {
    return jsonError("Invalid teacher sign-up code", 403);
  }

  const admin = getSupabaseAdmin();
  if (!admin) return jsonError("Server is missing SUPABASE_SERVICE_ROLE_KEY", 500);

  // Don't silently convert an account that already has student game data.
  const { data: profile } = await admin.from("player_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  if (profile) {
    return jsonError("This account is already set up as a student. Register a separate teacher account.", 409);
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const pick = (value: unknown, fallback: unknown) =>
    (typeof value === "string" && value.trim()) || (typeof fallback === "string" && fallback.trim()) || "";
  const firstName = pick(body.first_name, meta.first_name).slice(0, 100) || "Teacher";
  const lastName = pick(body.last_name, meta.last_name).slice(0, 100) || "";

  const { error: roleError } = await admin
    .from("app_user_roles")
    .upsert({ user_id: user.id, role: "teacher", updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (roleError) return jsonError(roleError.message, 500);

  const { error: profileError } = await admin
    .from("teacher_profiles")
    .upsert({ user_id: user.id, first_name: firstName, last_name: lastName }, { onConflict: "user_id" });
  if (profileError) return jsonError(profileError.message, 500);

  attempts.delete(user.id);
  return NextResponse.json({ role: "teacher" });
}
