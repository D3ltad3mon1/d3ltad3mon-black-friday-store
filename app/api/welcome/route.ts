import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// POST /api/welcome { email, name } with Authorization: Bearer <session token>
// — sends Craig's approved short welcome ONLY after successful login
// (OTP verify / magic-link session), once per user: the server verifies the
// session email matches and bfs_profiles.welcomed is not already true.
// mail (logo at top, no Friday offers).
// Provider order: Brevo first when BREVO_API_KEY + WELCOME_FROM_EMAIL are set
// (Brevo verifies a single sender email, so no owned domain is needed);
// otherwise Resend when RESEND_API_KEY is set. With neither configured it
// reports configured:false honestly — it never fakes a send. $0: both free
// tiers cover this.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? "").trim().slice(0, 160);
  const name = String(body?.name ?? "").trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Valid email required." }, { status: 400 });
  }
  // Welcome mail goes out only AFTER login: a valid Supabase session for
  // this exact email is required — never on email submit alone.
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ sent: false, error: "Sign in first." }, { status: 401 });
  const { data: authData, error: authErr } = await supabaseServer.auth.getUser(token);
  if (authErr || !authData?.user?.email || authData.user.email.toLowerCase() !== email.toLowerCase()) {
    return NextResponse.json({ sent: false, error: "Session does not match email." }, { status: 401 });
  }
  const { data: prof } = await supabaseServer.from("bfs_profiles").select("welcomed").eq("email", email.toLowerCase()).maybeSingle();
  if (prof?.welcomed) return NextResponse.json({ sent: false, alreadyWelcomed: true });
  const brevoKey = process.env.BREVO_API_KEY;
  const brevoFromEmail = (process.env.WELCOME_FROM_EMAIL || "").trim();
  const resendKey = process.env.RESEND_API_KEY;
  const useBrevo = Boolean(brevoKey && brevoFromEmail);
  if (!useBrevo && !resendKey) {
    return NextResponse.json({ sent: false, configured: false });
  }
  const subject = "Welcome to D3LTASTORE 🎉";
  const from = process.env.WELCOME_FROM || "Craig — D3LTASTORE <onboarding@resend.dev>";
  const site = "https://d3ltastore.vercel.app";
  const html = `<!doctype html><html><body style="margin:0;background:#f6f6f6;font-family:Montserrat,Arial,Helvetica,sans-serif;color:#111">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;padding:32px 28px">
    <div style="text-align:center;padding-bottom:20px;border-bottom:3px solid #C8F542">
      <img src="${site}/d3lta-logo.png" alt="D3LTASTORE logo" width="120" style="display:block;margin:0 auto 8px" />
      <div style="font-size:22px;letter-spacing:.5px"><strong>D3LTA</strong><span style="font-weight:300">STORE</span></div>
    </div>
    <h1 style="font-size:24px;margin:26px 0 10px">Welcome to D3LTASTORE!</h1>
    <p style="font-size:15px;line-height:1.65">Hi${name ? ` ${name}` : " there"},</p>
    <p style="font-size:15px;line-height:1.65">I'm Craig — welcome to D3LTASTORE, and thank you for joining us. Your account is ready, and you can now shop our services and tools, track your orders, and check out easily on WhatsApp.</p>
    <p style="font-size:15px;line-height:1.65">Need help with anything? Just reply to this mail or message us on WhatsApp.</p>
    <p style="margin:24px 0"><a href="${site}" style="background:#111;color:#fff;text-decoration:none;padding:13px 28px;border-radius:999px;font-weight:bold;font-size:15px">Start shopping</a></p>
    <p style="font-size:15px;line-height:1.65">Happy shopping!<br/><br/>— Craig<br/>D3LTASTORE<br/><a href="${site}" style="color:#111">d3ltastore.vercel.app</a></p>
    <p style="font-size:12px;color:#888;line-height:1.5;border-top:1px solid #eee;padding-top:14px;margin-top:28px">You're receiving this mail because you created an account on D3LTASTORE with this Gmail address. If that wasn't you, you can ignore this mail.</p>
  </div></body></html>`;
  const text = `Welcome to D3LTASTORE!\n\nHi${name ? ` ${name}` : " there"},\n\nI'm Craig — welcome to D3LTASTORE, and thank you for joining us. Your account is ready, and you can now shop our services and tools, track your orders, and check out easily on WhatsApp.\n\nNeed help with anything? Just reply to this mail or message us on WhatsApp.\n\nHappy shopping!\n\n— Craig\nD3LTASTORE\nd3ltastore.vercel.app\n\nYou're receiving this mail because you created an account on D3LTASTORE with this Gmail address. If that wasn't you, you can ignore this mail.`;
  try {
    const r = useBrevo
      ? await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": brevoKey as string,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            sender: { name: "Craig — D3LTASTORE", email: brevoFromEmail },
            to: [{ email, ...(name ? { name } : {}) }],
            subject,
            htmlContent: html,
            textContent: text,
          }),
        })
      : await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [email],
            subject,
            html,
            text,
          }),
        });
    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      return NextResponse.json(
        { sent: false, configured: true, provider: useBrevo ? "brevo" : "resend", error: `Mail service rejected the send (${r.status}). ${detail.slice(0, 200)}` },
        { status: 502 }
      );
    }
    await supabaseServer.from("bfs_profiles").upsert({ email: email.toLowerCase(), welcomed: true }, { onConflict: "email" });
    return NextResponse.json({ sent: true, configured: true, provider: useBrevo ? "brevo" : "resend" });
  } catch {
    return NextResponse.json({ sent: false, configured: true, provider: useBrevo ? "brevo" : "resend", error: "Mail service unreachable." }, { status: 502 });
  }
}
