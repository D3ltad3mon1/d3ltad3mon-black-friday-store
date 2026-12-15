import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { isFridayLagos, isStoreOpen, nextFridayLagos } from "@/lib/store";

export const dynamic = "force-dynamic";

// GET /api/status — open every day; Fridays are discount-price days.
export async function GET() {
  const { data } = await supabase
    .from("bfs_settings")
    .select("value")
    .eq("key", "force")
    .maybeSingle();
  const force = (data?.value as { mode?: string } | null)?.mode ?? null;
  const now = new Date();
  return NextResponse.json({
    open: isStoreOpen(now, force),
    force,
    isFriday: isFridayLagos(now),
    nextFriday: nextFridayLagos(now).toISOString(),
    nextOpening: null,
    fridays: [],
  });
}
