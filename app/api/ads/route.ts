import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// GET /api/ads — visible (not hidden) ads, in display order.
export async function GET() {
  const { data, error } = await supabase
    .from("bfs_ads")
    .select("*")
    .eq("hidden", false)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ads: data ?? [] });
}
