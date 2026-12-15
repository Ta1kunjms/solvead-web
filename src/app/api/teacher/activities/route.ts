import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher } from "@/lib/server/auth";
import { isActivityType, isOutputType } from "@/lib/activity-config";

type CreateActivityPayload = {
  level_id?: unknown;
  title?: unknown;
  instructions?: unknown;
  activity_type?: unknown;
  passing_score?: unknown;
  sort_order?: unknown;
  is_required?: unknown;
  is_published?: unknown;
  output_type?: unknown;
  button_label?: unknown;
};

export async function POST(request: NextRequest) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const payload = (await request.json().catch(() => ({}))) as CreateActivityPayload;
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const levelId = typeof payload.level_id === "string" ? payload.level_id : "";

  if (!isUuid(levelId) || !title) {
    return jsonError("Missing required fields: level_id, title", 400);
  }

  if (payload.activity_type !== undefined && !isActivityType(payload.activity_type)) {
    return jsonError("Invalid activity_type", 400);
  }
  if (payload.output_type !== undefined && !isOutputType(payload.output_type)) {
    return jsonError("Invalid output_type", 400);
  }

  const buttonLabel = typeof payload.button_label === "string" ? payload.button_label.trim() : "";
  if (buttonLabel.length > 50) return jsonError("button_label exceeds 50 characters", 400);

  const passingScore =
    typeof payload.passing_score === "number" && Number.isFinite(payload.passing_score)
      ? Math.max(0, Math.min(100, Math.floor(payload.passing_score)))
      : 70;

  const buildInsert = (sortOrder: number) =>
    supabase
      .from("activities")
      .insert({
        level_id: levelId,
        title,
        instructions: typeof payload.instructions === "string" ? payload.instructions.trim() || null : null,
        activity_type: isActivityType(payload.activity_type) ? payload.activity_type : "quiz",
        output_type: isOutputType(payload.output_type) ? payload.output_type : "none",
        button_label: buttonLabel || "Open Activity",
        passing_score: passingScore,
        is_required: typeof payload.is_required === "boolean" ? payload.is_required : true,
        is_published: typeof payload.is_published === "boolean" ? payload.is_published : false,
        created_by: user.id,
        sort_order: sortOrder,
      })
      .select("id");

  const nextSortOrder = async () => {
    const { data } = await supabase
      .from("activities")
      .select("sort_order")
      .eq("level_id", levelId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data?.sort_order ?? 0) + 1;
  };

  const requested =
    typeof payload.sort_order === "number" && Number.isFinite(payload.sort_order)
      ? Math.max(1, Math.floor(payload.sort_order))
      : null;

  let { data, error } = await buildInsert(requested ?? (await nextSortOrder()));

  // Unique (level_id, sort_order): a requested slot may be taken, or another insert raced us.
  if (error?.code === "23505") {
    ({ data, error } = await buildInsert(await nextSortOrder()));
  }

  if (error) return jsonError(error.message, 500);

  return NextResponse.json({ id: data?.[0]?.id, success: true }, { status: 201 });
}
