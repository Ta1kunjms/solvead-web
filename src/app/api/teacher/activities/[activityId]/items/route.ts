import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, jsonError, requireTeacher } from "@/lib/server/auth";
import { isItemType } from "@/lib/activity-config";

type Params = { activityId: string };

// answer_key / explanation are hidden from the browser by column privileges,
// so every read here uses the service-role client (after the teacher check).
const ITEM_COLUMNS = "id, prompt, item_type, max_points, answer_key, explanation, scenario_tag, is_required, options_json, sort_order";

async function activityExists(admin: SupabaseClient, activityId: string) {
  if (!isUuid(activityId)) return false;
  const { data } = await admin.from("activities").select("id").eq("id", activityId).maybeSingle();
  return Boolean(data);
}

const toPoints = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1000, Math.round(value))) : null;

const toChoices = (value: unknown) => {
  if (value === null) return null;
  if (!value || typeof value !== "object") return undefined;
  const choices = (value as { choices?: unknown }).choices;
  if (!Array.isArray(choices)) return undefined;
  return { choices: choices.filter((c): c is string => typeof c === "string").map((c) => c.trim()).filter(Boolean).slice(0, 20) };
};

const toText = (value: unknown) => (typeof value === "string" ? value.trim() || null : null);

export async function GET(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { activityId } = await params;
  if (!(await activityExists(auth.admin, activityId))) return jsonError("Activity not found", 404);

  const { data, error } = await auth.admin
    .from("activity_items")
    .select(ITEM_COLUMNS)
    .eq("activity_id", activityId)
    .order("sort_order", { ascending: true });

  if (error) return jsonError(error.message, 500);
  return NextResponse.json({ items: data ?? [] });
}

export async function POST(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { activityId } = await params;
  if (!(await activityExists(auth.admin, activityId))) return jsonError("Activity not found", 404);

  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const prompt = typeof payload.prompt === "string" ? payload.prompt.trim() : "";
  if (!prompt) return jsonError("Prompt is required", 400);
  if (!isItemType(payload.item_type)) return jsonError("Invalid item_type", 400);

  let sortOrder = typeof payload.sort_order === "number" && Number.isFinite(payload.sort_order) ? Math.max(1, Math.floor(payload.sort_order)) : null;
  if (sortOrder === null) {
    const { data: last } = await auth.admin
      .from("activity_items")
      .select("sort_order")
      .eq("activity_id", activityId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    sortOrder = (last?.sort_order ?? 0) + 1;
  }

  const { data, error } = await auth.admin
    .from("activity_items")
    .insert({
      activity_id: activityId,
      prompt,
      item_type: payload.item_type,
      max_points: toPoints(payload.max_points) ?? 1,
      answer_key: toText(payload.answer_key),
      explanation: toText(payload.explanation),
      scenario_tag: toText(payload.scenario_tag),
      is_required: typeof payload.is_required === "boolean" ? payload.is_required : true,
      options_json: toChoices(payload.options_json) ?? null,
      sort_order: sortOrder,
    })
    .select(ITEM_COLUMNS)
    .single();

  if (error) {
    return jsonError(error.code === "23505" ? "Another item already uses that order number" : error.message, 400);
  }
  return NextResponse.json({ item: data }, { status: 201 });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { activityId } = await params;
  if (!(await activityExists(auth.admin, activityId))) return jsonError("Activity not found", 404);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const itemId = typeof body.itemId === "string" ? body.itemId.trim() : "";
  if (!isUuid(itemId)) return jsonError("itemId is required", 400);

  const updates: Record<string, unknown> = {};
  if (typeof body.prompt === "string") {
    const prompt = body.prompt.trim();
    if (!prompt) return jsonError("Prompt cannot be empty", 400);
    updates.prompt = prompt;
  }
  if (body.item_type !== undefined) {
    if (!isItemType(body.item_type)) return jsonError("Invalid item_type", 400);
    updates.item_type = body.item_type;
  }
  const points = toPoints(body.max_points);
  if (points !== null) updates.max_points = points;
  if (body.answer_key !== undefined) updates.answer_key = toText(body.answer_key);
  if (body.explanation !== undefined) updates.explanation = toText(body.explanation);
  if (body.scenario_tag !== undefined) updates.scenario_tag = toText(body.scenario_tag);
  if (typeof body.is_required === "boolean") updates.is_required = body.is_required;
  if (typeof body.sort_order === "number" && Number.isFinite(body.sort_order)) updates.sort_order = Math.max(1, Math.floor(body.sort_order));
  if (body.options_json !== undefined) {
    const choices = toChoices(body.options_json);
    if (choices !== undefined) updates.options_json = choices;
  }

  if (Object.keys(updates).length === 0) return jsonError("No valid updates provided", 400);

  const { data, error } = await auth.admin
    .from("activity_items")
    .update(updates)
    .eq("id", itemId)
    .eq("activity_id", activityId)
    .select(ITEM_COLUMNS)
    .maybeSingle();

  if (error) {
    return jsonError(error.code === "23505" ? "Another item already uses that order number" : error.message, 400);
  }
  if (!data) return jsonError("Item not found", 404);
  return NextResponse.json({ item: data });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { activityId } = await params;
  if (!(await activityExists(auth.admin, activityId))) return jsonError("Activity not found", 404);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const itemId = typeof body.itemId === "string" ? body.itemId.trim() : "";
  if (!isUuid(itemId)) return jsonError("itemId is required", 400);

  const { error } = await auth.admin.from("activity_items").delete().eq("id", itemId).eq("activity_id", activityId);
  if (error) return jsonError(error.message, 500);
  return NextResponse.json({ success: true });
}
