import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher } from "@/lib/server/auth";
import { removeActivityContent } from "@/lib/server/activity-storage";

type Params = { activityId: string };

// Uploads go through ./presign + ./confirm (signed upload straight to storage),
// which avoids platform request-body limits. This route only removes content.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin } = auth;

  const { activityId } = await params;
  if (!isUuid(activityId)) return jsonError("Activity not found", 404);

  const { data: activity } = await admin.from("activities").select("id").eq("id", activityId).maybeSingle();
  if (!activity) return jsonError("Activity not found", 404);

  const { error } = await admin.from("activities").update({ html_url: null }).eq("id", activityId);
  if (error) return jsonError(error.message, 500);

  await removeActivityContent(admin, activityId);
  return NextResponse.json({ html_url: null });
}
