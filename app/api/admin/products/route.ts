import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";
import { adminUnauthorized, isAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// Admin product management (separate admin site calls these).
// Every handler requires the admin passcode header — see lib/admin-auth.ts.
// POST — create a product: { name, category, price_kobo|null, normal_price_kobo|null, image_url, description }
// PATCH — update a product by id: { id, ...fields }
// DELETE — delete a product: ?id=…

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}


const SECTIONS = ["apps", "clothing", "gaming"];
function cleanSection(v: unknown): string {
  const s = String(v ?? "apps").trim().toLowerCase();
  return SECTIONS.includes(s) ? s : "apps";
}
function cleanStringArray(v: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x).trim().slice(0, maxLen)).filter(Boolean).slice(0, maxItems);
}

export async function POST(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim().slice(0, 100);
  if (!name) return NextResponse.json({ error: "Product name is required." }, { status: 400 });
  let id = slugify(name) || `product-${Date.now().toString(36)}`;
  const { data: existing } = await supabase.from("bfs_products").select("id").eq("id", id).maybeSingle();
  if (existing) id = `${id}-${Date.now().toString(36)}`;
  const price_kobo =
    body?.price_kobo === null || body?.price_kobo === undefined || body?.price_kobo === ""
      ? null
      : Math.max(0, Math.floor(Number(body.price_kobo)));
  const normal_price_kobo =
    body?.normal_price_kobo === null || body?.normal_price_kobo === undefined || body?.normal_price_kobo === ""
      ? null
      : Math.max(0, Math.floor(Number(body.normal_price_kobo)));
  const { data, error } = await supabase
    .from("bfs_products")
    .insert({
      id,
      name,
      category: String(body?.category ?? "General").trim().slice(0, 40) || "General",
      price_kobo,
      normal_price_kobo,
      image_url: String(body?.image_url ?? "").trim() || "/images/placeholder.jpg",
      description: String(body?.description ?? "").trim().slice(0, 500),
      // Lagos Life price is optional plain text — empty means "no Lagos Life price".
      lagos_life_price: String(body?.lagos_life_price ?? "").trim().slice(0, 40) || null,
      section: cleanSection(body?.section),
      edition: String(body?.edition ?? "").trim().slice(0, 60) || null,
      sizes: cleanStringArray(body?.sizes, 20, 20),
      images: cleanStringArray(body?.images, 8, 2000000),
      stock:
        body?.stock === null || body?.stock === undefined || body?.stock === ""
          ? null
          : Math.max(0, Math.floor(Number(body.stock))),
      hidden: false,
      sort_order: 99,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ product: data });
}

export async function PATCH(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const body = await req.json().catch(() => null);
  const id = String(body?.id ?? "");
  if (!id) return NextResponse.json({ error: "Missing product id." }, { status: 400 });
  const patch: Record<string, unknown> = {};
  if (body?.name !== undefined) patch.name = String(body.name).trim().slice(0, 100);
  if (body?.category !== undefined) patch.category = String(body.category).trim().slice(0, 40);
  if (body?.price_kobo !== undefined) {
    patch.price_kobo =
      body.price_kobo === null || body.price_kobo === "" ? null : Math.max(0, Math.floor(Number(body.price_kobo)));
  }
  if (body?.normal_price_kobo !== undefined) {
    patch.normal_price_kobo =
      body.normal_price_kobo === null || body.normal_price_kobo === "" ? null : Math.max(0, Math.floor(Number(body.normal_price_kobo)));
  }
  if (body?.image_url !== undefined) patch.image_url = String(body.image_url).trim();
  if (body?.description !== undefined) patch.description = String(body.description).trim().slice(0, 500);
  if (body?.lagos_life_price !== undefined) {
    const ll = String(body.lagos_life_price ?? "").trim().slice(0, 40);
    patch.lagos_life_price = ll || null;
  }
  if (body?.section !== undefined) patch.section = cleanSection(body.section);
  if (body?.edition !== undefined) patch.edition = String(body.edition ?? "").trim().slice(0, 60) || null;
  if (body?.sizes !== undefined) patch.sizes = cleanStringArray(body.sizes, 20, 20);
  if (body?.images !== undefined) patch.images = cleanStringArray(body.images, 8, 2000000);
  if (body?.stock !== undefined) {
    patch.stock =
      body.stock === null || body.stock === "" ? null : Math.max(0, Math.floor(Number(body.stock)));
  }
  if (body?.hidden !== undefined) patch.hidden = !!body.hidden;
  if (body?.sort_order !== undefined) patch.sort_order = Math.floor(Number(body.sort_order) || 0);
  const { data, error } = await supabase.from("bfs_products").update(patch).eq("id", id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ product: data });
}

export async function DELETE(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "Missing product id." }, { status: 400 });
  const { error } = await supabase.from("bfs_products").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: id });
}

// GET — all products including hidden ones (admin view).
export async function GET(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const { data, error } = await supabase
    .from("bfs_products")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ products: data ?? [] });
}
