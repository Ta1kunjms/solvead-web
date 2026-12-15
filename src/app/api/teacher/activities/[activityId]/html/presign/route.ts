import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher } from "@/lib/server/auth";
import { ACTIVITY_HTML_BUCKET, MAX_ACTIVITY_UPLOAD_BYTES, sanitizeFileName } from "@/lib/activity-files";

type Params = { activityId: string };

const ALLOWED_EXTENSIONS = [".html", ".htm", ".zip"];

export async function POST(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin } = auth;

  const { activityId } = await params;
  if (!isUuid(activityId)) return jsonError("Activity not found", 404);

  const { data: activity } = await admin.from("activities").select("id").eq("id", activityId).maybeSingle();
  if (!activity) return jsonError("Activity not found", 404);

  let body: { fileName?: unknown; fileSize?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const fileName = typeof body.fileName === "string" ? body.fileName : "";
  const fileSize = typeof body.fileSize === "number" ? body.fileSize : 0;

  if (!fileName) return jsonError("fileName is required", 400);
  // Browsers report inconsistent MIME types for ZIPs (often empty), so the extension decides.
  if (!ALLOWED_EXTENSIONS.some((ext) => fileName.toLowerCase().endsWith(ext))) {
    return jsonError("Only .html, .htm, or .zip files are supported", 400);
  }
  if (!Number.isFinite(fileSize) || fileSize <= 0) return jsonError("fileSize must be a positive number", 400);
  if (fileSize > MAX_ACTIVITY_UPLOAD_BYTES) return jsonError("File exceeds 200MB limit", 400);

  const storagePath = `activities/${activityId}/uploads/${crypto.randomUUID()}-${sanitizeFileName(fileName, "upload.html")}`;

  const { data, error } = await admin.storage.from(ACTIVITY_HTML_BUCKET).createSignedUploadUrl(storagePath);
  if (error || !data) return jsonError(error?.message ?? "Failed to create upload URL", 500);

  return NextResponse.json({ presignedUrl: data.signedUrl, storagePath: data.path, token: data.token });
}
