import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";
import { isFridayLagos } from "@/lib/store";

export const dynamic = "force-dynamic";

// GET /api/products — visible (not hidden) products, in display order.
// Lagos Life prices are Friday-only (Africa/Lagos): stripped entirely
// from this public response on other days. Admin uses its own route.
export async function GET() {
  const { data, error } = await supabase
    .from("bfs_products")
    .select("*")
    .eq("hidden", false)
    .order("sort_order", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const friday = isFridayLagos(new Date());
  const products = (data ?? []).map((p: Record<string, unknown>) => {
    if (friday) return p;
    const { lagos_life_price: _stripped, ...rest } = p;
    void _stripped;
    return rest;
  });
  return NextResponse.json({ products });
}
