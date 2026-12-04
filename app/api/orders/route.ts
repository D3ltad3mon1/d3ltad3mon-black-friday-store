import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { isStoreOpen } from "@/lib/store";

export const dynamic = "force-dynamic";

const GIFT_PRICE_KOBO = 2_000_000; // Video Call App — ₦20,000

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// GET /api/orders — list orders (admin), newest first.
export async function GET() {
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
  const visitor_id = String(body.visitor_id ?? "").slice(0, 80);
  const gift_claim_id = body.gift_claim_id ? String(body.gift_claim_id) : null;

  // Store must be open (unless the owner forced it open).
  const { data: forceRow } = await supabase
    .from("bfs_settings")
    .select("value")
    .eq("key", "force")
    .maybeSingle();
  const force = (forceRow?.value as { mode?: string } | null)?.mode ?? null;
  if (!isStoreOpen(new Date(), force)) {
    return NextResponse.json(
      { error: "The store is closed. It opens only on Fridays in December (Dec 4, 11, 18, 25)." },
      { status: 403 }
    );
  }

  // Load the products and recompute the total server-side.
  const ids = body.items.map((it: { product_id: string }) => String(it.product_id));
  const { data: products, error: prodErr } = await supabase
    .from("bfs_products")
    .select("id,name,price_kobo,image_url,hidden")
    .in("id", ids);
  if (prodErr) return NextResponse.json({ error: prodErr.message }, { status: 500 });
  const byId = new Map((products ?? []).map((p) => [p.id, p]));

  const orderItems: { product_id: string; name: string; price_kobo: number; qty: number; image_url: string }[] = [];
  let total = 0;
  for (const it of body.items) {
    const pid = String(it.product_id);
    const qty = Math.max(1, Math.min(99, Math.floor(Number(it.qty) || 1)));
    const p = byId.get(pid);
    if (!p || p.hidden) return NextResponse.json({ error: `Product not available: ${pid}` }, { status: 400 });
    if (p.price_kobo === null || p.price_kobo === undefined) {
      return NextResponse.json({ error: `Price not set yet for ${p.name}.` }, { status: 400 });
    }
    orderItems.push({ product_id: pid, name: p.name, price_kobo: p.price_kobo, qty, image_url: p.image_url });
    total += p.price_kobo * qty;
  }

  // Optional treasure-hunt gift: the hidden Video Call App at ₦20,000.
  let giftClaim: { id: string; visitor_id: string; order_id: string | null } | null = null;
  if (gift_claim_id) {
    const { data: claim } = await supabase
      .from("bfs_gift_claims")
      .select("id,visitor_id,order_id")
      .eq("id", gift_claim_id)
      .maybeSingle();
    if (!claim) return NextResponse.json({ error: "Gift claim not found." }, { status: 400 });
    if (claim.order_id) return NextResponse.json({ error: "This gift was already used in an order." }, { status: 400 });
    if (visitor_id && claim.visitor_id !== visitor_id) {
      return NextResponse.json({ error: "This gift belongs to another visitor." }, { status: 400 });
    }
    giftClaim = claim;
    orderItems.push({
      product_id: "video-call-app-gift",
      name: "Video Call App (Treasure Hunt Gift)",
      price_kobo: GIFT_PRICE_KOBO,
      qty: 1,
      image_url: "/images/video-call.jpg",
    });
    total += GIFT_PRICE_KOBO;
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
      status: "placed",
      gift_claim_id: giftClaim ? giftClaim.id : null,
    })
    .select("*")
    .single();
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

  // Consume the gift claim so it cannot be ordered twice.
  if (giftClaim) {
    await supabase.from("bfs_gift_claims").update({ order_id: orderId }).eq("id", giftClaim.id);
  }
  return NextResponse.json({ order });
}
