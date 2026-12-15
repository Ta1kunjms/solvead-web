import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher } from "@/lib/server/auth";
import { isActivityType, isOutputType } from "@/lib/activity-config";
import { removeActivityContent } from "@/lib/server/activity-storage";

type Params = { activityId: string };

const ACTIVITY_COLUMNS =
  "id, level_id, title, instructions, html_url, activity_type, passing_score, is_required, is_published, sort_order, output_type, button_label";

export async function GET(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;

  const { activityId } = await params;
  if (!isUuid(activityId)) return jsonError("Activity not found", 404);

  const { data, error } = await auth.supabase.from("activities").select(ACTIVITY_COLUMNS).eq("id", activityId).maybeSingle();
  if (error) return jsonError(error.message, 500);
  if (!data) return jsonError("Activity not found", 404);

  return NextResponse.json({ activity: data });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;

  const { activityId } = await params;
  if (!isUuid(activityId)) return jsonError("Activity not found", 404);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const updates: Record<string, unknown> = {};

  if (typeof body.title === "string") {
    const title = body.title.trim();
    if (!title) return jsonError("Title cannot be empty", 400);
    updates.title = title;
  }
  if (body.instructions !== undefined) updates.instructions = typeof body.instructions === "string" ? body.instructions : null;
  if (body.activity_type !== undefined) {
    if (!isActivityType(body.activity_type)) return jsonError("Invalid activity_type", 400);
    updates.activity_type = body.activity_type;
  }
  if (typeof body.passing_score === "number" && Number.isFinite(body.passing_score)) {
    updates.passing_score = Math.max(0, Math.min(100, Math.floor(body.passing_score)));
  }
  if (typeof body.is_required === "boolean") updates.is_required = body.is_required;
  if (typeof body.is_published === "boolean") updates.is_published = body.is_published;
  if (typeof body.sort_order === "number" && Number.isFinite(body.sort_order)) {
    updates.sort_order = Math.max(1, Math.floor(body.sort_order));
  }
  if (body.output_type !== undefined) {
    if (!isOutputType(body.output_type)) return jsonError("Invalid output_type", 400);
    updates.output_type = body.output_type;
  }
  if (typeof body.button_label === "string") {
    const label = body.button_label.trim();
    if (label.length > 50) return jsonError("button_label exceeds 50 characters", 400);
    updates.button_label = label || "Open Activity";
  }

  if (Object.keys(updates).length === 0) return jsonError("No valid updates provided", 400);

  const { data, error } = await auth.supabase
    .from("activities")
    .update(updates)
    .eq("id", activityId)
    .select(ACTIVITY_COLUMNS)
    .maybeSingle();

  if (error) {
    return jsonError(error.code === "23505" ? "Another activity in this level already uses that sort order" : error.message, 400);
  }
  if (!data) return jsonError("Activity not found", 404);

  return NextResponse.json({ activity: data });
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin } = auth;

  const { activityId } = await params;
  if (!isUuid(activityId)) return jsonError("Activity not found", 404);

  const { data: activity } = await admin.from("activities").select("id").eq("id", activityId).maybeSingle();
  if (!activity) return jsonError("Activity not found", 404);

  const { error } = await admin.from("activities").delete().eq("id", activityId);
  if (error) return jsonError(error.message, 500);

  // Remove every stored file (all versions, nested folders included).
  await removeActivityContent(admin, activityId);

  return NextResponse.json({ success: true });
}
