# Deltastore — Black Friday Store

Services and tools at Black Friday prices. Open only on Fridays in December 2026
(Dec 4, 11, 18, 25, Africa/Lagos), with a live countdown, WhatsApp checkout and an
invite-to-unlock treasure hunt. The admin is a separate dashboard at `/admin`.

## Stack

- Next.js 14 (App Router) + React 18 + Tailwind CSS
- Supabase (Postgres) for products, orders, gift claims, hunt starts, reviews,
  service requests and settings. Tables use the `bfs_` prefix and live in the
  Contact Keeper Supabase project (`hxuhlnfowqseghfotjti`).
- Deployed on Vercel (Hobby). No paid services.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the Supabase values
npm run dev
```

## Environment variables

Set these in Vercel (Project → Settings → Environment Variables). Never commit
real keys.

- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase publishable (anon) key

## Supabase tables

Created in the `hxuhlnfowqseghfotjti` project (see `supabase/schema.sql` in the
repo history / workspace). All tables are prefixed `bfs_`:

- `bfs_products` — id, name, category, price_kobo (NULL = not set), normal_price_kobo,
  image_url, description, hidden, sort_order
- `bfs_orders` — id, items (jsonb), total_kobo, customer_name, customer_phone,
  status, gift_claim_id
- `bfs_gift_claims` — id, gift_number (UNIQUE, 1–3), visitor_id, claimed_at, order_id
- `bfs_hunt_starts` — id, visitor_id, invite_code, started_at
- `bfs_reviews` — id, author, rating, text
- `bfs_service_requests` — id, name, contact, details, status
- `bfs_settings` — key, value (jsonb); `force` = `{ "mode": "open" | "closed" | null }`

Row Level Security is enabled with permissive anon policies (the storefront and
the hidden admin route share the anon key, matching the original build).

## Store rules

- Opens only on the December 2026 Fridays (Dec 4, 11, 18, 25, Africa/Lagos).
  Ordering is enforced server-side in `POST /api/orders`.
- Products with no price show “Price drops Friday” and cannot be ordered.
- Treasure hunt: an invite link (`?invite=CODE`) unlocks the hunt. Exactly 3 gifts
  of the hidden Video Call App (₦20,000) unlock 5, 10 and 20 minutes after the
  visitor starts. One per visitor, first come first served.
- Checkout ends in an order success screen with a Pay on WhatsApp button
  (+2348078074747).
