import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { FRIDAY_DATES, isStoreOpen, nextOpening } from "@/lib/store";

export const dynamic = "force-dynamic";

// GET /api/status — whether the store is open right now, and the next opening.
export async function GET() {
  const { data } = await supabase
    .from("bfs_settings")
    .select("value")
    .eq("key", "force")
    .maybeSingle();
  const force = (data?.value as { mode?: string } | null)?.mode ?? null;
  const open = isStoreOpen(new Date(), force);
  const next = nextOpening(new Date());
  return NextResponse.json({
    open,
    force,
    fridays: FRIDAY_DATES,
    nextOpening: next ? next.toISOString() : null,
  });
}
