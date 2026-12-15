import { NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher, requireUser } from "@/lib/server/auth";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return jsonError("Missing level id", 400);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  if (typeof body.title === "string") {
    const title = body.title.trim();
    if (!title) return jsonError("Title cannot be empty", 400);
    updates.title = title.slice(0, 200);
  }
  if (typeof body.announcement === "string") updates.announcement = body.announcement.slice(0, 2000);
  if (typeof body.geometry_focus === "string") {
    const focus = body.geometry_focus.trim();
    if (!focus) return jsonError("Geometry focus cannot be empty", 400);
    updates.geometry_focus = focus.slice(0, 200);
  }

  if (Object.keys(updates).length === 0) return jsonError("No fields to update", 400);

  const { error } = await auth.supabase.from("levels").update(updates).eq("id", id);
  if (error) return jsonError(error.message, 500);

  return NextResponse.json({ ok: true });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  if (!isUuid(id)) return jsonError("Missing id", 400);

  const { data, error } = await ctx.supabase
    .from("levels")
    .select("id, level_number, title, geometry_focus, announcement")
    .eq("id", id)
    .maybeSingle();
  if (error) return jsonError(error.message, 500);

  return NextResponse.json(data || null);
}
