import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";
import { isFridayLagos } from "@/lib/store";

// Lagos Life is Friday-only: strip it from order items on other days.
function stripLagos<T extends { items?: unknown }>(orders: T[]): T[] {
  if (isFridayLagos(new Date())) return orders;
  return orders.map((o) => ({
    ...o,
    items: Array.isArray(o.items)
      ? o.items.map((it: Record<string, unknown>) => { const { lagos_life_price: _s, ...rest } = it; void _s; return rest; })
      : o.items,
  }));
}

export const dynamic = "force-dynamic";

// GET /api/orders/lookup?order_id=… or ?phone=…
// Public order lookup for the "My Orders" tab. Returns ONLY the order(s)
// matching the supplied order id or phone number — never the full list.
// Response fields are limited to what a customer needs to track an order.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const orderId = (url.searchParams.get("order_id") ?? "").trim().slice(0, 80);
  const phoneRaw = (url.searchParams.get("phone") ?? "").trim().slice(0, 40);
  const email = (url.searchParams.get("email") ?? "").trim().toLowerCase().slice(0, 160);

  if (!orderId && !phoneRaw && !email) {
    return NextResponse.json(
      { error: "Enter your order ID or your WhatsApp number to find your order." },
      { status: 400 }
    );
  }

  // Only the fields a customer needs — no internal columns.
  const select = "id,items,total_kobo,customer_name,status,created_at";

  if (email) {
    const { data, error } = await supabase
      .from("bfs_orders")
      .select(select)
      .eq("customer_email", email)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ orders: stripLagos(data ?? []) });
  }

  if (orderId) {
    const { data, error } = await supabase
      .from("bfs_orders")
      .select(select)
      .eq("id", orderId)
      .limit(1);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ orders: stripLagos(data ?? []) });
  }

  // Phone lookup: match on the last 10 digits so +234…, 234…, and 0… forms
  // of the same number all find the same order.
  const digits = phoneRaw.replace(/\D/g, "");
  const tail = digits.slice(-10);
  if (tail.length < 10) {
    return NextResponse.json({ error: "That phone number looks incomplete." }, { status: 400 });
  }
  const { data, error } = await supabase
    .from("bfs_orders")
    .select(select)
    .ilike("customer_phone", `%${tail}`)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ orders: stripLagos(data ?? []) });
}
