// Server-only admin auth for the Deltastore admin API routes.
//
// The admin panel is unlocked with a passcode (entered once per browser
// session). The admin page sends that passcode back as the
// `x-admin-passcode` header on every admin API call, and these routes
// verify it here, on the server. This file is server code only — it is
// never sent to the browser, so the passcode cannot be read from
// "view source" or browser Inspect.
//
// The passcode is Craig's own passcode for the admin panel. It is checked
// with a constant-time comparison so a wrong guess does not leak timing.
import { NextResponse } from "next/server";

// The admin passcode, stored server-side only. Never import this file
// from a client component.
const ADMIN_PASSCODE = "08078074747";

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// True when the request carries the correct admin passcode header.
export function isAdminRequest(req: Request): boolean {
  const supplied = req.headers.get("x-admin-passcode") ?? "";
  return timingSafeEqual(supplied.trim(), ADMIN_PASSCODE);
}

// Standard 401 response for admin routes.
export function adminUnauthorized(): NextResponse {
  return NextResponse.json({ error: "Admin passcode required." }, { status: 401 });
}
