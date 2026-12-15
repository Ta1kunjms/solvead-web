import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Runs before matched requests (Next.js 16 "proxy", formerly middleware).
 *
 * 1. CSRF guard: state-changing /api requests must come from this origin.
 *    Sandboxed activity content runs with an opaque origin ("Origin: null"),
 *    so this also stops uploaded HTML from calling the API as the student.
 * 2. Supabase session refresh: keeps auth cookies fresh so server components
 *    and route handlers see a valid session (server components cannot write cookies).
 */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function isCrossOriginMutation(request: NextRequest) {
  if (SAFE_METHODS.has(request.method)) return false;
  if (!request.nextUrl.pathname.startsWith("/api/")) return false;

  const origin = request.headers.get("origin");
  // Browsers always send Origin on cross-origin POST/PATCH/DELETE; non-browser clients may omit it.
  if (origin === null) return false;
  if (origin === "null") return true;

  try {
    return new URL(origin).host !== request.nextUrl.host;
  } catch {
    return true;
  }
}

export async function proxy(request: NextRequest) {
  if (isCrossOriginMutation(request)) {
    return NextResponse.json({ error: "Cross-origin request blocked" }, { status: 403 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Refreshes the session if the access token expired. Do not remove.
  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: [
    // Everything except static assets, images, the service worker, and activity
    // content (/api/activities/<id>/v/... is cookie-less, capability-URL content).
    "/((?!_next/static|_next/image|favicon.png|sw.js|manifest.webmanifest|icons/|assets/|api/activities/[^/]+/v/).*)",
  ],
};
