import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/server/auth";
import { ACTIVITY_HTML_BUCKET, parseVersionedHtmlUrl, untrustedContentHeaders } from "@/lib/activity-files";
import { injectActivityBridge } from "@/lib/activity-bridge";

type Params = { activityId: string };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] as string);

const errorPage = (message: string, status: number) =>
  new NextResponse(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Error</title>
<style>body{font-family:system-ui,sans-serif;background:#f3f4f6;margin:0;padding:20px}.box{background:#fff;border-radius:8px;padding:40px;max-width:500px;margin:40px auto;box-shadow:0 1px 3px rgba(0,0,0,.1)}h1{color:#dc2626;margin:0 0 10px}p{color:#6b7280;margin:0}.code{color:#9ca3af;font-size:14px;margin-top:20px}</style>
</head><body><div class="box"><h1>Activity Content Unavailable</h1><p>${escapeHtml(message)}</p><div class="code">Error ${status}</div></div></body></html>`,
    { status, headers: untrustedContentHeaders("text/html; charset=utf-8", "no-store") },
  );

/**
 * Entry point used by the iframe. Access is checked with the caller's session
 * (RLS: published activities, or any activity for teachers), then the browser
 * is redirected to the versioned content URL.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const { activityId } = await params;
  if (!isUuid(activityId)) return errorPage("Activity not found", 404);

  const supabase = await getSupabaseServerClient();
  if (!supabase) return errorPage("Supabase is not configured", 500);

  const { data: activity } = await supabase
    .from("activities")
    .select("id, html_url")
    .eq("id", activityId)
    .maybeSingle();

  if (!activity) return errorPage("Activity not found", 404);

  const versioned = parseVersionedHtmlUrl(activity.html_url, activityId);
  if (versioned) {
    return new NextResponse(null, {
      status: 302,
      headers: { Location: activity.html_url as string, "Cache-Control": "no-store" },
    });
  }

  // Legacy single-file uploads stored before content versioning.
  const admin = getSupabaseAdmin();
  const client = admin ?? supabase;
  const { data: file, error } = await client.storage
    .from(ACTIVITY_HTML_BUCKET)
    .download(`activities/${activityId}/activity.html`);

  if (error || !file) {
    return errorPage("The activity content file could not be found. Please contact your teacher.", 404);
  }

  return new NextResponse(injectActivityBridge(await file.text()), {
    status: 200,
    headers: untrustedContentHeaders("text/html; charset=utf-8", "no-store"),
  });
}
