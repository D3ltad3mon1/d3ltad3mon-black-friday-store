import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";
import { adminUnauthorized, isAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// Admin ad management (separate admin site calls these).
// Every handler requires the admin passcode header — see lib/admin-auth.ts.
// POST — create an ad: { title?, image_url, link_url? }
// PATCH — update an ad by id: { id, ...fields }
// DELETE — delete an ad: ?id=…

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

export async function POST(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const body = await req.json().catch(() => null);
  const image_url = String(body?.image_url ?? "").trim();
  if (!image_url) return NextResponse.json({ error: "An ad needs an image." }, { status: 400 });
  const title = String(body?.title ?? "").trim().slice(0, 100);
  const id = slugify(title) || `ad-${Date.now().toString(36)}`;
  const { data, error } = await supabase
    .from("bfs_ads")
    .insert({
      id,
      image_url,
      link_url: String(body?.link_url ?? "").trim().slice(0, 500),
      title,
      hidden: false,
      sort_order: 99,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ad: data });
}

export async function PATCH(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const body = await req.json().catch(() => null);
  const id = String(body?.id ?? "");
  if (!id) return NextResponse.json({ error: "Missing ad id." }, { status: 400 });
  const patch: Record<string, unknown> = {};
  if (body?.title !== undefined) patch.title = String(body.title).trim().slice(0, 100);
  if (body?.image_url !== undefined) patch.image_url = String(body.image_url).trim();
  if (body?.link_url !== undefined) patch.link_url = String(body.link_url).trim().slice(0, 500);
  if (body?.hidden !== undefined) patch.hidden = !!body.hidden;
  if (body?.sort_order !== undefined) patch.sort_order = Math.floor(Number(body.sort_order) || 0);
  const { data, error } = await supabase.from("bfs_ads").update(patch).eq("id", id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ad: data });
}

export async function DELETE(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "Missing ad id." }, { status: 400 });
  const { error } = await supabase.from("bfs_ads").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: id });
}

// GET — all ads including hidden ones (admin view).
export async function GET(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const { data, error } = await supabase
    .from("bfs_ads")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ads: data ?? [] });
}
