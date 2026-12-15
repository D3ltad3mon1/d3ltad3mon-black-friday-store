import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// GET /api/reviews — list reviews, newest first.
export async function GET() {
  const { data, error } = await supabase
    .from("bfs_reviews")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ reviews: data ?? [] });
}

// POST /api/reviews — a visitor posts a review.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const text = String(body?.text ?? "").trim().slice(0, 500);
  if (!text) return NextResponse.json({ error: "Please write a review." }, { status: 400 });
  const author = String(body?.author ?? "Customer").trim().slice(0, 60) || "Customer";
  const rating = Math.max(1, Math.min(5, Math.floor(Number(body?.rating) || 5)));
  const { data, error } = await supabase
    .from("bfs_reviews")
    .insert({ id: newId("rev"), author, rating, text })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ review: data });
}
