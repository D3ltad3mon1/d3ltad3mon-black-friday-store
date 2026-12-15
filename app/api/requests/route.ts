import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";
import { adminUnauthorized, isAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// GET /api/requests — list custom service requests (admin), newest first.
// Admin-only: requires the admin passcode header — see lib/admin-auth.ts.
// (POST below stays public: it is a visitor submitting a request.)
export async function GET(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const { data, error } = await supabase
    .from("bfs_service_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ requests: data ?? [] });
}

// POST /api/requests — a visitor requests a custom service.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const details = String(body?.details ?? "").trim().slice(0, 1000);
  if (!details) return NextResponse.json({ error: "Please describe the service you need." }, { status: 400 });
  const name = String(body?.name ?? "").trim().slice(0, 80);
  const contact = String(body?.contact ?? "").trim().slice(0, 80);
  const { data, error } = await supabase
    .from("bfs_service_requests")
    .insert({ id: newId("req"), name, contact, details, status: "new" })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ request: data });
}
