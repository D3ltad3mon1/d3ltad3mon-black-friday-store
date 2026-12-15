// Store opening rules: open ONLY on Fridays in December 2026,
// in the Africa/Lagos timezone, plus an owner force-open/force-closed
// override stored in the bfs_settings table.
export const FRIDAY_DATES = ["2026-12-04", "2026-12-11", "2026-12-18", "2026-12-25"];
export const TIMEZONE = "Africa/Lagos";
export const WHATSAPP_NUMBER = "2348078074747";

// Parts of "now" in the Africa/Lagos timezone.
export function lagosParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateKey: string;
} {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== "literal") parts[p.type] = p.value;
  }
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, hour, minute, second, dateKey };
}

// Is the given date one of the December 2026 Fridays?
export function isFridayDate(dateKey: string): boolean {
  return FRIDAY_DATES.includes(dateKey);
}

// Next opening instant (a Friday 00:00 Lagos) at or after `from`.
// Returns null once December 2026 is over.
export function nextOpening(from: Date = new Date()): Date | null {
  for (const key of FRIDAY_DATES) {
    const [y, m, d] = key.split("-").map(Number);
    // Lagos is UTC+1 (WAT, no DST). Build the UTC instant for 00:00 Lagos.
    const opening = new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - 60 * 60 * 1000);
    const endOfDay = new Date(opening.getTime() + 24 * 60 * 60 * 1000);
    if (from < endOfDay) return opening;
  }
  return null;
}

// True when the store should accept orders right now.
// 2026-12-15 redesign: the store is OPEN EVERY DAY. Fridays are discount
// days (Friday prices apply), not the only opening day. The owner can
// still force-close from Admin in an emergency.
export function isStoreOpen(now: Date = new Date(), force: string | null = null): boolean {
  void now;
  if (force === "closed") return false;
  return true;
}

// Is it Friday right now in Africa/Lagos? (Discount-price day.)
export function isFridayLagos(now: Date = new Date()): boolean {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    weekday: "short",
  }).format(now);
  return weekday === "Fri";
}

// Next Friday 00:00 Lagos (for the discount countdown). If today is
// Friday, returns next week's Friday.
export function nextFridayLagos(from: Date = new Date()): Date {
  const { year, month, day } = lagosParts(from);
  // Lagos midnight today as a UTC instant (Lagos = UTC+1, no DST).
  const todayMidnightUtc = Date.UTC(year, month - 1, day, 0, 0, 0) - 60 * 60 * 1000;
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 5 = Friday
  let add = (5 - dow + 7) % 7;
  if (add === 0) add = 7;
  return new Date(todayMidnightUtc + add * 24 * 60 * 60 * 1000);
}

// Effective price today: normal price every day, Friday/discount price
// on Fridays. Mapping of existing fields: price_kobo = Friday price,
// normal_price_kobo = normal price. If no normal price is set, the
// Friday price is also the everyday price.
export function effectivePriceKobo(
  p: { price_kobo: number | null; normal_price_kobo: number | null },
  friday: boolean
): number | null {
  if (friday) return p.price_kobo ?? p.normal_price_kobo;
  return p.normal_price_kobo ?? p.price_kobo;
}

export function hasFridayDiscount(p: {
  price_kobo: number | null;
  normal_price_kobo: number | null;
}): boolean {
  return (
    p.price_kobo !== null &&
    p.normal_price_kobo !== null &&
    p.normal_price_kobo > p.price_kobo
  );
}

export function countdownParts(target: Date, now: Date = new Date()): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
} {
  const totalMs = Math.max(0, target.getTime() - now.getTime());
  const seconds = Math.floor(totalMs / 1000);
  return {
    days: Math.floor(seconds / 86400),
    hours: Math.floor((seconds % 86400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
    totalMs,
  };
}

// Build a WhatsApp order message + link.
// payMethod "lagos_life" says the customer will pay with Lagos Life money
// so Craig can confirm it in the chat; otherwise it is a normal naira order.
export function whatsappOrderLink(
  order: {
    id: string;
    items: { name: string; qty: number; price_kobo: number; size?: string | null; lagos_life_price?: string | null }[];
    total_kobo: number;
    customer_name: string;
  },
  payMethod?: "whatsapp" | "lagos_life"
): string {
  // Lagos Life is Friday-only: never mention it in the message on other days.
  if (!isFridayLagos()) payMethod = "whatsapp";
  const lines = [
    `Hello Deltastore! I just placed an order on D3LTASTORE.`,
    ...(payMethod === "lagos_life"
      ? [`I will pay with Lagos Life money. Please confirm my payment.`]
      : []),
    `Order: ${order.id}`,
    `Name: ${order.customer_name || "-"}`,
    ``,
    ...order.items.map((it) => {
      const base = `- ${it.name}${it.size ? ` (Size ${it.size})` : ""} x${it.qty} — ${formatNaira(it.price_kobo * it.qty)}`;
      // When paying with Lagos Life, show the per-product Lagos Life price too.
      return payMethod === "lagos_life" && it.lagos_life_price
        ? `${base} (Lagos Life: ${it.lagos_life_price})`
        : base;
    }),
    ``,
    `Total: ${formatNaira(order.total_kobo)}`,
    `Please confirm my order. Thank you!`,
  ];
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function formatNaira(kobo: number): string {
  return "₦" + Math.round(kobo / 100).toLocaleString("en-NG");
}

export function formatNairaFromKobo(kobo: number | null | undefined): string | null {
  if (kobo === null || kobo === undefined) return null;
  return formatNaira(kobo);
}
