import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// GET /api/products — visible (not hidden) products, in display order.
export async function GET() {
  const { data, error } = await supabase
    .from("bfs_products")
    .select("*")
    .eq("hidden", false)
    .order("sort_order", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ products: data ?? [] });
}
