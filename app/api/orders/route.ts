import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";
import { effectivePriceKobo, isFridayLagos, isStoreOpen } from "@/lib/store";
import { adminUnauthorized, isAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// GET /api/orders — list orders (admin), newest first.
// Admin-only: requires the admin passcode header — see lib/admin-auth.ts.
// (POST below stays public: it is the customer checkout.)
export async function GET(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const { data, error } = await supabase
    .from("bfs_orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ orders: data ?? [] });
}

// POST /api/orders — place an order. Server-enforced:
// the store must be open, totals are recomputed from DB prices,
// and every item must have a price set.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
  }
  const customer_name = String(body.customer_name ?? "").slice(0, 120);
  const customer_phone = String(body.customer_phone ?? "").slice(0, 40);
  const customer_email = String(body.customer_email ?? "").trim().toLowerCase().slice(0, 160);
  const visitor_id = String(body.visitor_id ?? "").slice(0, 80);

  // Store must be open (unless the owner forced it open).
  const { data: forceRow } = await supabase
    .from("bfs_settings")
    .select("value")
    .eq("key", "force")
    .maybeSingle();
  const force = (forceRow?.value as { mode?: string } | null)?.mode ?? null;
  if (!isStoreOpen(new Date(), force)) {
    return NextResponse.json(
      { error: "The store is temporarily closed. Please try again shortly." },
      { status: 403 }
    );
  }

  // Load the products and recompute the total server-side.
  const ids = body.items.map((it: { product_id: string }) => String(it.product_id));
  const { data: products, error: prodErr } = await supabase
    .from("bfs_products")
    .select("id,name,price_kobo,normal_price_kobo,image_url,hidden,lagos_life_price,sizes,stock")
    .in("id", ids);
  if (prodErr) return NextResponse.json({ error: prodErr.message }, { status: 500 });
  const byId = new Map((products ?? []).map((p) => [p.id, p]));

  const friday = isFridayLagos(new Date());
  const orderItems: { product_id: string; name: string; price_kobo: number; qty: number; image_url: string; size: string | null; lagos_life_price: string | null }[] = [];
  let total = 0;
  for (const it of body.items) {
    const pid = String(it.product_id);
    const qty = Math.max(1, Math.min(99, Math.floor(Number(it.qty) || 1)));
    const p = byId.get(pid);
    if (!p || p.hidden) return NextResponse.json({ error: `Product not available: ${pid}` }, { status: 400 });
    // Normal price every day; Friday/discount price on Fridays (Lagos).
    const unit = effectivePriceKobo(p, friday);
    if (unit === null || unit === undefined) {
      return NextResponse.json({ error: `Price not set yet for ${p.name}.` }, { status: 400 });
    }
    const sizeRaw = String((it as { size?: string }).size ?? "").trim().slice(0, 20);
    const allowedSizes: string[] = Array.isArray(p.sizes) ? p.sizes : [];
    const size = sizeRaw && (allowedSizes.length === 0 || allowedSizes.includes(sizeRaw)) ? sizeRaw : null;
    orderItems.push({ product_id: pid, name: p.name, price_kobo: unit, qty, image_url: p.image_url, size, lagos_life_price: friday ? ((p.lagos_life_price as string | null) ?? null) : null });
    total += unit * qty;
  }

  const orderId = newId("ord");
  const { data: order, error: insErr } = await supabase
    .from("bfs_orders")
    .insert({
      id: orderId,
      items: orderItems,
      total_kobo: total,
      customer_name,
      customer_phone,
      customer_email,
      status: "placed",
    })
    .select("*")
    .single();
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

  return NextResponse.json({ order });
}
