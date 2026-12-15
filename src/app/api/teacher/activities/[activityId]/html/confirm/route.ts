import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher } from "@/lib/server/auth";
import { ACTIVITY_HTML_BUCKET, isSafeRelativePath } from "@/lib/activity-files";
import { listAllObjects, publishActivityContent, removeActivityContent, removeObjects } from "@/lib/server/activity-storage";

type Params = { activityId: string };

/**
 * Finalizes a signed upload: validates the staged file, publishes it into a new
 * version folder, switches activities.html_url, then deletes older content.
 * If anything fails before the switch, the previous version keeps working.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin } = auth;

  const { activityId } = await params;
  if (!isUuid(activityId)) return jsonError("Activity not found", 404);

  const { data: activity } = await admin.from("activities").select("id").eq("id", activityId).maybeSingle();
  if (!activity) return jsonError("Activity not found", 404);

  let body: { storagePath?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const storagePath = typeof body.storagePath === "string" ? body.storagePath : "";
  const stagingPrefix = `activities/${activityId}/uploads/`;
  if (!storagePath.startsWith(stagingPrefix) || !isSafeRelativePath(storagePath)) {
    return jsonError("storagePath does not belong to this activity", 400);
  }

  const { data: file, error: downloadError } = await admin.storage.from(ACTIVITY_HTML_BUCKET).download(storagePath);
  if (downloadError || !file) return jsonError("Uploaded file not found in storage", 404);

  const fileName = storagePath.slice(storagePath.lastIndexOf("/") + 1);
  const result = await publishActivityContent(admin, activityId, fileName, Buffer.from(await file.arrayBuffer()));

  // The staged upload is no longer needed either way.
  await removeObjects(admin, ACTIVITY_HTML_BUCKET, [storagePath]);

  if (!result.ok) return jsonError(result.error, 400);

  const { error: updateError } = await admin.from("activities").update({ html_url: result.htmlUrl }).eq("id", activityId);
  if (updateError) {
    // Roll back only the new version; the previous one is still referenced.
    const newFiles = await listAllObjects(admin, ACTIVITY_HTML_BUCKET, `activities/${activityId}/${result.version}`);
    await removeObjects(admin, ACTIVITY_HTML_BUCKET, newFiles);
    return jsonError(updateError.message, 500);
  }

  // Delete previous versions, legacy files and leftover staging uploads.
  await removeActivityContent(admin, activityId, result.version);

  return NextResponse.json({ success: true, htmlUrl: result.htmlUrl, files: result.fileCount });
}
