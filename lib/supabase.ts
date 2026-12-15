import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

// Client-side Supabase client (anon/publishable key — safe for the browser).
// Server routes use the same client; business rules are enforced in the API
// routes before any write reaches Supabase.
// NOTE: the fetch is forced to `no-store` so Next.js never serves a cached
// Supabase response (e.g. a stale store open/closed flag) from its Data Cache.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: (url, options) =>
      fetch(url, { ...(options ?? {}), cache: "no-store" }),
  },
});

export type Product = {
  id: string;
  name: string;
  category: string;
  price_kobo: number | null;
  normal_price_kobo: number | null;
  image_url: string;
  description: string;
  // Lagos Life price Craig sets per product (plain text, e.g. "5000").
  // Null/empty means no Lagos Life price — nothing shows for that product.
  lagos_life_price: string | null;
  // 2026-12-15 redesign: store section + clothing/gaming extras.
  section?: string | null; // "apps" | "clothing" | "gaming"
  edition?: string | null;
  sizes?: string[] | null;
  images?: string[] | null;
  stock?: number | null;
  hidden: boolean;
  sort_order: number;
  created_at?: string;
};

export type Ad = {
  id: string;
  image_url: string;
  link_url: string;
  title: string;
  hidden: boolean;
  sort_order: number;
  created_at?: string;
};

export type OrderItem = {
  product_id: string;
  name: string;
  price_kobo: number;
  qty: number;
  image_url: string;
  size?: string | null;
  lagos_life_price?: string | null;
};

export type Profile = {
  email: string;
  name: string;
  dp_url: string;
  wishlist: string[];
  welcomed: boolean;
};

export type Order = {
  id: string;
  items: OrderItem[];
  total_kobo: number;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  status: string;
  gift_claim_id: string | null;
  created_at: string;
};

export type Review = {
  id: string;
  author: string;
  rating: number;
  text: string;
  created_at: string;
};

export type ServiceRequest = {
  id: string;
  name: string;
  contact: string;
  details: string;
  status: string;
  created_at: string;
};

export type GiftClaim = {
  id: string;
  gift_number: number;
  visitor_id: string;
  claimed_at: string;
  order_id: string | null;
};

export type HuntStart = {
  id: string;
  visitor_id: string;
  invite_code: string;
  started_at: string;
};
