// One-shot data copy for the 2026-12-15 database migration:
// OLD shared Supabase project -> Craig's own Supabase project.
//
// POST /api/admin/migrate   (header: x-admin-passcode)
//   Reads all 9 bfs_* tables from the OLD project (paginated, anon key —
//   old RLS is permissive), upserts them into the NEW project via the
//   server service_role client (supabaseServer, RLS-bypassing), and
//   returns per-table counts only. No row data / PII in the response.
//   Idempotent: upsert on primary key, safe to re-run (e.g. right before
//   the env switch to catch new orders). Delete this route after the
//   migration is verified.
//
// Required env (Vercel, server-only except the NEXT_PUBLIC_ pair):
//   OLD_SUPABASE_URL            https://hxuhlnfowqseghfotjti.supabase.co
//   OLD_SUPABASE_ANON_KEY       old project's anon key (env only, no code)
//   NEXT_PUBLIC_SUPABASE_URL    NEW project URL
//   SUPABASE_SERVICE_ROLE_KEY   NEW project secret/service_role key
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseServer, hasServiceRoleKey } from "@/lib/supabase-server";
import { adminUnauthorized, isAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TABLES: { name: string; pk: string }[] = [
  { name: "bfs_products", pk: "id" },
  { name: "bfs_orders", pk: "id" },
  { name: "bfs_reviews", pk: "id" },
  { name: "bfs_service_requests", pk: "id" },
  { name: "bfs_settings", pk: "key" },
  { name: "bfs_ads", pk: "id" },
  { name: "bfs_profiles", pk: "email" },
  { name: "bfs_gift_claims", pk: "id" },
  { name: "bfs_hunt_starts", pk: "id" },
];

const PAGE = 1000;
const CHUNK = 500;

type TableResult = {
  table: string;
  old_count: number | null;
  copied: number;
  new_count: number | null;
  error?: string;
};

export async function POST(req: Request) {
  if (!isAdminRequest(req)) return adminUnauthorized();

  const oldUrl = process.env.OLD_SUPABASE_URL || "";
  const oldAnonKey = process.env.OLD_SUPABASE_ANON_KEY || "";
  const newUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

  const missing = [
    !oldUrl && "OLD_SUPABASE_URL",
    !oldAnonKey && "OLD_SUPABASE_ANON_KEY",
    !newUrl && "NEXT_PUBLIC_SUPABASE_URL",
    !hasServiceRoleKey && "SUPABASE_SERVICE_ROLE_KEY",
  ].filter(Boolean);
  if (missing.length > 0) {
    return NextResponse.json(
      { ok: false, configured: false, missing },
      { status: 500 }
    );
  }
  if (oldUrl.replace(/\/$/, "") === newUrl.replace(/\/$/, "")) {
    return NextResponse.json(
      { ok: false, error: "OLD_SUPABASE_URL equals NEXT_PUBLIC_SUPABASE_URL — refusing to copy a project onto itself." },
      { status: 400 }
    );
  }

  const oldClient = createClient(oldUrl, oldAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (url, options) =>
        fetch(url, { ...(options ?? {}), cache: "no-store" }),
    },
  });

  const results: TableResult[] = [];

  for (const { name, pk } of TABLES) {
    const result: TableResult = {
      table: name,
      old_count: null,
      copied: 0,
      new_count: null,
    };
    try {
      // Paginated read of every row from the old project, ordered by PK
      // so pages are stable.
      const rows: Record<string, unknown>[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await oldClient
          .from(name)
          .select("*")
          .order(pk, { ascending: true })
          .range(from, from + PAGE - 1);
        if (error) throw new Error(`old read: ${error.message}`);
        rows.push(...((data ?? []) as Record<string, unknown>[]));
        if (!data || data.length < PAGE) break;
      }
      result.old_count = rows.length;

      // Idempotent upsert into the new project, chunked.
      for (let i = 0; i < rows.length; i += CHUNK) {
        const { error } = await supabaseServer
          .from(name)
          .upsert(rows.slice(i, i + CHUNK), { onConflict: pk });
        if (error) throw new Error(`new upsert: ${error.message}`);
        result.copied += Math.min(CHUNK, rows.length - i);
      }

      const { count, error: countError } = await supabaseServer
        .from(name)
        .select(pk, { count: "exact", head: true });
      if (countError) throw new Error(`new count: ${countError.message}`);
      result.new_count = count;
    } catch (e) {
      result.error = e instanceof Error ? e.message : "unknown error";
    }
    results.push(result);
  }

  const ok = results.every(
    (r) => !r.error && r.old_count !== null && r.new_count !== null && r.new_count >= r.old_count
  );
  return NextResponse.json({ ok, tables: results }, { status: ok ? 200 : 500 });
}
