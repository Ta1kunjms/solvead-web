/**
 * Pure helpers for activity HTML/ZIP content (no I/O; unit-tested).
 *
 * Storage layout (bucket "activity-html"):
 *   activities/<activityId>/uploads/<uuid>-<name>   staging area for signed uploads
 *   activities/<activityId>/<version>/<zip tree>    published content, one folder per upload
 *   activities/<activityId>/activity.html           legacy single-file uploads
 *
 * Published content is served from
 *   /api/activities/<activityId>/v/<version>/<entry path>
 * so relative URLs inside the HTML resolve to sibling files, and every upload
 * gets fresh URLs (no stale caches). The version is a random 128-bit id, which
 * makes the URL a capability: it is only revealed through the RLS-protected
 * activities row.
 */

export const ACTIVITY_HTML_BUCKET = "activity-html";
export const MAX_ACTIVITY_UPLOAD_BYTES = 200_000_000;
export const MAX_ZIP_ENTRIES = 5_000;
export const MAX_ZIP_UNCOMPRESSED_BYTES = 400_000_000;

const VERSION_PATTERN = /^v[0-9a-f]{32}$/;

export function newContentVersion(): string {
  const hex =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `v${hex}`;
}

export const isContentVersion = (value: unknown): value is string =>
  typeof value === "string" && VERSION_PATTERN.test(value);

/**
 * True for a safe relative path: no absolute paths, backslashes, drive letters,
 * empty segments, "." or ".." segments, or control characters.
 */
export function isSafeRelativePath(path: string): boolean {
  if (typeof path !== "string" || path.length === 0 || path.length > 1024) return false;
  if (/[\u0000-\u001f\\:]/.test(path)) return false;
  if (path.startsWith("/")) return false;
  const segments = path.split("/");
  return segments.every((segment) => segment.length > 0 && segment !== "." && segment !== "..");
}

/** Keeps letters, digits, dot, dash and underscore; never returns an empty name. */
export function sanitizeFileName(name: string, fallback = "file"): string {
  const base = (name ?? "").split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[._]+/, "")
    .slice(0, 100);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function versionedContentPath(activityId: string, version: string, relativePath: string) {
  return `activities/${activityId}/${version}/${relativePath}`;
}

export function versionedHtmlUrl(activityId: string, version: string, entryPath: string) {
  const encoded = entryPath.split("/").map(encodeURIComponent).join("/");
  return `/api/activities/${activityId}/v/${version}/${encoded}`;
}

/** Extracts the version from an html_url produced by versionedHtmlUrl(). */
export function parseVersionedHtmlUrl(htmlUrl: string | null | undefined, activityId: string) {
  if (!htmlUrl) return null;
  const prefix = `/api/activities/${activityId}/v/`;
  if (!htmlUrl.startsWith(prefix)) return null;
  const rest = htmlUrl.slice(prefix.length);
  const slash = rest.indexOf("/");
  if (slash <= 0) return null;
  const version = rest.slice(0, slash);
  if (!isContentVersion(version)) return null;
  return { version, entryPath: decodeURIComponent(rest.slice(slash + 1)) };
}

/** Picks the main HTML file: the shallowest index.html, else the shallowest .html/.htm. */
export function pickEntryHtml(paths: string[]): string | null {
  const htmlFiles = paths.filter((path) => /\.html?$/i.test(path) && !path.split("/").some((s) => s.startsWith("__MACOSX")));
  if (htmlFiles.length === 0) return null;
  const depth = (path: string) => path.split("/").length;
  const sorted = [...htmlFiles].sort((a, b) => {
    const aIndex = /(^|\/)index\.html?$/i.test(a) ? 0 : 1;
    const bIndex = /(^|\/)index\.html?$/i.test(b) ? 0 : 1;
    return depth(a) - depth(b) || aIndex - bIndex || a.localeCompare(b);
  });
  return sorted[0];
}

const CONTENT_TYPES: Record<string, string> = {
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  webm: "video/webm",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  svg: "image/svg+xml",
  webp: "image/webp",
  ico: "image/x-icon",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  json: "application/json",
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  eot: "application/vnd.ms-fontobject",
  txt: "text/plain; charset=utf-8",
  pdf: "application/pdf",
  wasm: "application/wasm",
  xml: "application/xml",
  vtt: "text/vtt",
};

export function getContentType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

/** Content types that can run script when opened as a document; served sandboxed. */
export const isActiveContentType = (contentType: string) =>
  contentType.startsWith("text/html") || contentType.startsWith("image/svg+xml") || contentType.startsWith("application/xml");

/**
 * Headers for untrusted activity content. The CSP `sandbox` directive gives the
 * document an opaque origin even when opened directly in a tab, so it can never
 * read the app's cookies/storage or call the API as the student.
 */
export function untrustedContentHeaders(contentType: string, cacheControl: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
  if (isActiveContentType(contentType)) {
    headers["Content-Security-Policy"] =
      "sandbox allow-scripts allow-popups allow-pointer-lock allow-modals; frame-ancestors 'self'";
  }
  return headers;
}
