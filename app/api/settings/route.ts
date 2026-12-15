import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";
import { adminUnauthorized, isAdminRequest } from "@/lib/admin-auth";
import { isFridayLagos } from "@/lib/store";

export const dynamic = "force-dynamic";

// GET /api/settings — all store settings. Public: the storefront reads
// the "force" setting to know whether the store is open.
export async function GET(req: Request) {
  const { data, error } = await supabase.from("bfs_settings").select("key,value");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const settings: Record<string, unknown> = {};
  for (const row of data ?? []) settings[row.key] = row.value;
  // Lagos Life is Friday-only: hide its setting from the public on
  // other days (admin still reads it to manage the toggle).
  if (!isFridayLagos(new Date()) && !isAdminRequest(req)) delete settings.lagos_life;
  return NextResponse.json({ settings });
}

// POST /api/settings — set one setting: { key, value }.
// Admin-only: requires the admin passcode header — see lib/admin-auth.ts.
// Used by Admin (e.g. { key: "force", value: { mode: "open" | "closed" | null } }).
export async function POST(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const body = await req.json().catch(() => null);
  const key = String(body?.key ?? "").trim().slice(0, 60);
  if (!key) return NextResponse.json({ error: "Missing key." }, { status: 400 });
  const { data, error } = await supabase
    .from("bfs_settings")
    .upsert({ key, value: body?.value ?? null })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ setting: data });
}
