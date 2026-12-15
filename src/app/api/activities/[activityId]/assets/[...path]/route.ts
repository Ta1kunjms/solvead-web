import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/server/auth";
import { ACTIVITY_HTML_BUCKET, getContentType, isSafeRelativePath, untrustedContentHeaders } from "@/lib/activity-files";

const safeDecode = (segment: string) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return "";
  }
};

type Params = { activityId: string; path: string[] };

/**
 * Legacy asset route for uploads made before content versioning
 * (activities/<id>/assets/...). Only serves assets of published activities.
 * New uploads are served from /api/activities/<id>/v/<version>/...
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const { activityId, path } = await params;
  const relativePath = (path ?? []).map(safeDecode).join("/");

  if (!isUuid(activityId) || !isSafeRelativePath(relativePath)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: "Storage not configured" }, { status: 500 });

  const { data: activity } = await admin.from("activities").select("is_published").eq("id", activityId).maybeSingle();
  if (!activity?.is_published) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const { data: file, error } = await admin.storage
    .from(ACTIVITY_HTML_BUCKET)
    .download(`activities/${activityId}/assets/${relativePath}`);

  if (error || !file) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  return new NextResponse(file, {
    status: 200,
    headers: untrustedContentHeaders(getContentType(relativePath), "public, max-age=3600"),
  });
}
