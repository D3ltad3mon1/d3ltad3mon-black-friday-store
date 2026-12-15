// Server-only Supabase client for API routes (app/api/**).
//
// Migration switch prep (2026-12-15): Craig's own Supabase project
// (sukopxngirqwognburin) has RLS that denies anon reads of orders/requests,
// so API routes must use the service_role/secret key, which bypasses RLS.
// The admin passcode check in lib/admin-auth.ts remains the gate for admin
// routes; public routes enforce their own business rules before writing.
//
// SUPABASE_SERVICE_ROLE_KEY is server-only: set it in Vercel env vars,
// NEVER prefix it with NEXT_PUBLIC_, never import this file from client
// components. If the env var is absent (e.g. before the migration switch),
// this falls back to the anon/publishable client so current live behaviour
// against the old database does not break.
import { createClient } from "@supabase/supabase-js";

if (typeof window !== "undefined") {
  throw new Error("lib/supabase-server.ts must only be used on the server.");
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabaseServer = createClient(
  supabaseUrl,
  serviceRoleKey || anonKey,
  {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (url, options) =>
        fetch(url, { ...(options ?? {}), cache: "no-store" }),
    },
  }
);

// True when the privileged key is configured (post-switch). Lets routes or
// diagnostics report configuration honestly without exposing the key.
export const hasServiceRoleKey = Boolean(serviceRoleKey);
