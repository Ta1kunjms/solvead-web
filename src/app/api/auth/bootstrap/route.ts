import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { jsonError, requireUser } from "@/lib/server/auth";

/**
 * Returns the caller's role, creating the default 'student' role if the
 * account has none yet. The database trigger on auth.users normally does this;
 * this is the fallback for accounts created before the trigger existed.
 * Roles are never accepted from the browser.
 */
export async function POST() {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx.response;

  if (ctx.role) return NextResponse.json({ role: ctx.role });

  const admin = getSupabaseAdmin();
  if (!admin) return jsonError("Server is missing SUPABASE_SERVICE_ROLE_KEY", 500);

  const { error } = await admin
    .from("app_user_roles")
    .upsert({ user_id: ctx.user.id, role: "student" }, { onConflict: "user_id", ignoreDuplicates: true });
  if (error) return jsonError(error.message, 500);

  const { data } = await admin.from("app_user_roles").select("role").eq("user_id", ctx.user.id).maybeSingle();
  return NextResponse.json({ role: data?.role ?? "student" });
}
