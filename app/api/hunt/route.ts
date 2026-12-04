import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Treasure hunt: exactly 3 gifts of the hidden Video Call App (₦20,000).
// A visitor unlocks the hunt by opening the store through an invite link.
// Gift 1 unlocks 5 minutes after the visitor starts, gift 2 after 10,
// gift 3 after 20. One gift per visitor, first come first served.
const GIFT_UNLOCK_MINUTES = [5, 10, 20];
const GIFT_PRICE_KOBO = 2_000_000;

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// GET /api/hunt?visitor_id=… — hunt state for this visitor.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const visitor_id = url.searchParams.get("visitor_id") ?? "";
  const { data: starts } = await supabase
    .from("bfs_hunt_starts")
    .select("*")
    .eq("visitor_id", visitor_id)
    .order("started_at", { ascending: true })
    .limit(1);
  const start = starts?.[0] ?? null;
  const { data: claims } = await supabase
    .from("bfs_gift_claims")
    .select("id,gift_number,visitor_id,claimed_at,order_id")
    .order("gift_number", { ascending: true });
  const claimedByNumber = new Map((claims ?? []).map((c) => [c.gift_number, c]));
  const myClaim = (claims ?? []).find((c) => c.visitor_id === visitor_id) ?? null;
  const startedAt = start ? new Date(start.started_at).getTime() : null;
  const gifts = [1, 2, 3].map((n) => {
    const unlockAt = startedAt ? startedAt + GIFT_UNLOCK_MINUTES[n - 1] * 60 * 1000 : null;
    const claim = claimedByNumber.get(n) ?? null;
    return {
      number: n,
      unlockMinutes: GIFT_UNLOCK_MINUTES[n - 1],
      unlockAt: unlockAt ? new Date(unlockAt).toISOString() : null,
      claimed: !!claim,
      claimedByMe: claim?.visitor_id === visitor_id,
      claimId: claim?.id ?? null,
      orderId: claim?.order_id ?? null,
    };
  });
  return NextResponse.json({
    started: !!start,
    startedAt: start?.started_at ?? null,
    inviteCode: start?.invite_code ?? null,
    myClaimId: myClaim?.id ?? null,
    myGiftNumber: myClaim?.gift_number ?? null,
    gifts,
    closed: (claims ?? []).length >= 3,
  });
}

// POST /api/hunt — { action: "start" | "claim", visitor_id, invite_code?, gift_number? }
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? "");
  const visitor_id = String(body?.visitor_id ?? "").slice(0, 80);
  if (!visitor_id) return NextResponse.json({ error: "Missing visitor id." }, { status: 400 });

  if (action === "start") {
    const invite_code = String(body?.invite_code ?? "").slice(0, 120);
    if (!invite_code) return NextResponse.json({ error: "An invite link is needed to join the hunt." }, { status: 400 });
    const { data: existing } = await supabase
      .from("bfs_hunt_starts")
      .select("*")
      .eq("visitor_id", visitor_id)
      .limit(1);
    if (existing && existing.length > 0) return NextResponse.json({ started: existing[0] });
    const { data, error } = await supabase
      .from("bfs_hunt_starts")
      .insert({ id: newId("hunt"), visitor_id, invite_code })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ started: data });
  }

  if (action === "claim") {
    const gift_number = Math.floor(Number(body?.gift_number));
    if (![1, 2, 3].includes(gift_number)) {
      return NextResponse.json({ error: "Invalid gift." }, { status: 400 });
    }
    // Visitor must have unlocked the hunt via an invite.
    const { data: starts } = await supabase
      .from("bfs_hunt_starts")
      .select("*")
      .eq("visitor_id", visitor_id)
      .order("started_at", { ascending: true })
      .limit(1);
    const start = starts?.[0];
    if (!start) {
      return NextResponse.json({ error: "Join the hunt first with an invite link." }, { status: 400 });
    }
    const startedAt = new Date(start.started_at).getTime();
    const unlockAt = startedAt + GIFT_UNLOCK_MINUTES[gift_number - 1] * 60 * 1000;
    if (Date.now() < unlockAt) {
      const mins = Math.ceil((unlockAt - Date.now()) / 60000);
      return NextResponse.json({ error: `Gift ${gift_number} unlocks in about ${mins} minute(s). Keep the page open!` }, { status: 400 });
    }
    // One gift per visitor.
    const { data: myClaims } = await supabase
      .from("bfs_gift_claims")
      .select("id")
      .eq("visitor_id", visitor_id)
      .limit(1);
    if (myClaims && myClaims.length > 0) {
      return NextResponse.json({ error: "You already claimed a gift. One per person." }, { status: 400 });
    }
    // First come first served — the UNIQUE(gift_number) constraint rejects a race.
    const { data, error } = await supabase
      .from("bfs_gift_claims")
      .insert({ id: newId("gift"), gift_number, visitor_id })
      .select("*")
      .single();
    if (error) {
      return NextResponse.json({ error: "This gift was just claimed by someone else." }, { status: 409 });
    }
    return NextResponse.json({ claim: data });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
