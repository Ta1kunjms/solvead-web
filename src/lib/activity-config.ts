/** Allowed values, kept in sync with the CHECK constraints in supabase/schema.sql. */
export const ACTIVITY_TYPES = [
  "quiz",
  "graded",
  "motivation",
  "reading",
  "reference",
  "game",
  "other",
  "problem_solving",
  "reflection",
  "mixed",
] as const;

export const OUTPUT_TYPES = ["none", "photo", "file", "text"] as const;

export const ITEM_TYPES = ["multiple_choice", "short_answer", "true_false", "reflection"] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type OutputType = (typeof OUTPUT_TYPES)[number];
export type ItemType = (typeof ITEM_TYPES)[number];

export const isActivityType = (value: unknown): value is ActivityType =>
  typeof value === "string" && (ACTIVITY_TYPES as readonly string[]).includes(value);
export const isOutputType = (value: unknown): value is OutputType =>
  typeof value === "string" && (OUTPUT_TYPES as readonly string[]).includes(value);
export const isItemType = (value: unknown): value is ItemType =>
  typeof value === "string" && (ITEM_TYPES as readonly string[]).includes(value);

/** Accepts only http(s) URLs or app-relative paths; returns null otherwise. */
export function sanitizeResourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}
