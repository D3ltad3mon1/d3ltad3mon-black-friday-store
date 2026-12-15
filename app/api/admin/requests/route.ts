import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";
import { adminUnauthorized, isAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// PATCH /api/admin/requests — update a service request status: { id, status }
// Requires the admin passcode header — see lib/admin-auth.ts.
export async function PATCH(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();
  const body = await req.json().catch(() => null);
  const id = String(body?.id ?? "");
  const status = String(body?.status ?? "").trim().slice(0, 40);
  if (!id || !status) return NextResponse.json({ error: "Missing id or status." }, { status: 400 });
  const { data, error } = await supabase
    .from("bfs_service_requests")
    .update({ status })
    .eq("id", id)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ request: data });
}
