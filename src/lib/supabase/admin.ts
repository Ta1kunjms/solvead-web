import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role client. Bypasses RLS: only use it AFTER the caller has been
 * authenticated and authorized (see src/lib/server/auth.ts).
 *
 * The key must live in SUPABASE_SERVICE_ROLE_KEY. Never prefix it with
 * NEXT_PUBLIC_, which would let Next.js inline it into browser bundles.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
