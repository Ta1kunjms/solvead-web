import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid, jsonError, requireUser } from "@/lib/server/auth";
import { notifyTeachers } from "@/lib/server/progression";

const MIN_LENGTH = 10;
const MAX_LENGTH = 2000;

/**
 * GET: active reflection prompts. Optional ?activityId= / ?levelId= narrows to
 * prompts for that activity/level, falling back to the general prompts.
 * Also returns the IDs of prompts the student has already answered.
 */
export async function GET(request: NextRequest) {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx.response;
  const { supabase, user } = ctx;

  const url = new URL(request.url);
  const activityId = url.searchParams.get("activityId");
  const levelId = url.searchParams.get("levelId");

  const { data: prompts, error } = await supabase
    .from("reflection_prompts")
    .select("id, prompt, activity_id, level_id, sort_order")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error) return jsonError(error.message, 500);

  const all = prompts ?? [];
  const specific = all.filter(
    (prompt) => (activityId && prompt.activity_id === activityId) || (levelId && prompt.level_id === levelId),
  );
  const general = all.filter((prompt) => !prompt.activity_id && !prompt.level_id);

  const { data: answered } = await supabase.from("reflection_responses").select("prompt_id").eq("student_id", user.id);

  return NextResponse.json({
    prompts: specific.length > 0 ? specific : general,
    answered_prompt_ids: ((answered ?? []) as Array<{ prompt_id: string }>).map((row) => row.prompt_id),
  });
}

export async function POST(request: NextRequest) {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx.response;
  const { supabase, user } = ctx;

  const body = (await request.json().catch(() => ({}))) as { promptId?: unknown; responseText?: unknown };
  const promptId = typeof body.promptId === "string" ? body.promptId : "";
  const responseText = typeof body.responseText === "string" ? body.responseText.trim() : "";

  if (!isUuid(promptId) || !responseText) {
    return jsonError("Missing required fields: promptId, responseText", 400);
  }
  if (responseText.length < MIN_LENGTH || responseText.length > MAX_LENGTH) {
    return jsonError(`Response must be between ${MIN_LENGTH} and ${MAX_LENGTH} characters`, 400);
  }

  const { data: prompt } = await supabase
    .from("reflection_prompts")
    .select("id, prompt, level_id, is_active")
    .eq("id", promptId)
    .maybeSingle();
  if (!prompt || !prompt.is_active) return jsonError("Reflection prompt not found", 404);

  const { data: existing } = await supabase
    .from("reflection_responses")
    .select("id, reviewed_by")
    .eq("prompt_id", promptId)
    .eq("student_id", user.id)
    .maybeSingle();
  if (existing?.reviewed_by) {
    return jsonError("Your teacher has already reviewed this reflection, so it can no longer be changed.", 409);
  }

  // Students write their own reflections (allowed by RLS).
  const { data: saved, error: saveError } = await supabase
    .from("reflection_responses")
    .upsert({ prompt_id: promptId, student_id: user.id, response_text: responseText }, { onConflict: "prompt_id,student_id" })
    .select("id, prompt_id, response_text, created_at")
    .single();
  if (saveError) return jsonError("Could not save your reflection. Please try again.", 500);

  const admin = getSupabaseAdmin();
  if (admin) {
    const { data: profile } = await admin.from("player_profiles").select("first_name, last_name").eq("user_id", user.id).maybeSingle();
    const studentName = profile ? `${profile.first_name ?? "Student"} ${profile.last_name ?? ""}`.trim() : "A student";
    const shortPrompt = prompt.prompt.length > 120 ? `${prompt.prompt.slice(0, 117)}...` : prompt.prompt;
    await notifyTeachers(admin, {
      studentId: user.id,
      levelId: prompt.level_id ?? null,
      type: "flagged_reflection",
      message: `${studentName} submitted a reflection: ${shortPrompt}`,
    });
  }

  return NextResponse.json({ message: "Reflection response saved successfully", response: saved }, { status: 201 });
}
