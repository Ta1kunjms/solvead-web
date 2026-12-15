import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/server/auth";
import {
  ACTIVITY_HTML_BUCKET,
  getContentType,
  isContentVersion,
  isSafeRelativePath,
  parseVersionedHtmlUrl,
  untrustedContentHeaders,
  versionedContentPath,
} from "@/lib/activity-files";
import { injectActivityBridge } from "@/lib/activity-bridge";

const safeDecode = (segment: string) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return "";
  }
};

type Params = { activityId: string; version: string; path: string[] };

/**
 * Serves published activity content. The iframe runs in an opaque-origin
 * sandbox, so these requests usually carry no cookies; access is granted by
 * the unguessable version id, which is only revealed through the
 * RLS-protected activities row. Only the CURRENT version is served.
 */
const CURRENT_VERSION_TTL_MS = 30_000;
const currentVersionCache = new Map<string, { version: string | null; expires: number }>();

async function getCurrentVersion(activityId: string): Promise<string | null> {
  const cached = currentVersionCache.get(activityId);
  if (cached && cached.expires > Date.now()) return cached.version;

  const admin = getSupabaseAdmin();
  if (!admin) return null;
  const { data } = await admin.from("activities").select("html_url").eq("id", activityId).maybeSingle();
  const version = parseVersionedHtmlUrl(data?.html_url ?? null, activityId)?.version ?? null;

  currentVersionCache.set(activityId, { version, expires: Date.now() + CURRENT_VERSION_TTL_MS });
  if (currentVersionCache.size > 500) {
    const oldest = currentVersionCache.keys().next().value;
    if (oldest) currentVersionCache.delete(oldest);
  }
  return version;
}

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });

export async function GET(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const { activityId, version, path } = await params;
  const relativePath = (path ?? []).map(safeDecode).join("/");

  if (!isUuid(activityId) || !isContentVersion(version) || !isSafeRelativePath(relativePath)) {
    return notFound();
  }

  if ((await getCurrentVersion(activityId)) !== version) {
    return notFound();
  }

  const admin = getSupabaseAdmin();
  if (!admin) return new NextResponse("Storage not configured", { status: 500 });

  const { data: file, error } = await admin.storage
    .from(ACTIVITY_HTML_BUCKET)
    .download(versionedContentPath(activityId, version, relativePath));
  if (error || !file) return notFound();

  const contentType = getContentType(relativePath);

  if (contentType.startsWith("text/html")) {
    return new NextResponse(injectActivityBridge(await file.text()), {
      status: 200,
      headers: untrustedContentHeaders(contentType, "no-cache"),
    });
  }

  // Paths are versioned, so assets can be cached forever.
  return new NextResponse(file, {
    status: 200,
    headers: untrustedContentHeaders(contentType, "public, max-age=31536000, immutable"),
  });
}
