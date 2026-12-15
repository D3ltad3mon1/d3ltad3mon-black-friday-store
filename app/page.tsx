"use client";

// D3LTASTORE — 2026-12-15 redesign (Craig-approved):
// Nike.com style + app style, Mac traffic lights, logo lockup
// (mark + bold D3LTA + lighter STORE), sections Apps/Tools · Clothing
// Store · Quick Sales · Gaming Hub, Gmail sign-in link/code with login
// required before shopping, profile with DP, dark mode, open every day
// with Friday discount prices. Creative extras: search suggestions,
// filters/sort, wishlist, recently viewed, trending/new shelves,
// skeletons, toasts, quick-view gallery + zoom, size guide, stock
// badges, share, back-to-top, order timeline.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Ad, Product, Review } from "@/lib/supabase";
import { supabase } from "@/lib/supabase";
import {
  countdownParts,
  effectivePriceKobo,
  formatNaira,
  hasFridayDiscount,
  isFridayLagos,
  nextFridayLagos,
  whatsappOrderLink,
} from "@/lib/store";

const WHATSAPP_NUMBER = "2348078074747";
// Product entrance animation plays ONCE per product per visit —
// never re-triggers on scroll, re-render, section/filter switches.
const animatedProductIds = new Set<string>();

type Section = "apps" | "clothing" | "quick" | "gaming";
type View = "home" | "shop" | "orders" | "profile" | "login";
type PayMethod = "whatsapp" | "lagos_life";
type CartEntry = { id: string; size: string | null; qty: number };
type LookupOrder = {
  id: string;
  items: { name: string; qty: number; price_kobo: number; size?: string | null }[];
  total_kobo: number;
  customer_name: string;
  status: string;
  created_at: string;
};

const SECTIONS: { id: Section; label: string; tagline: string }[] = [
  { id: "apps", label: "Apps/Tools", tagline: "Digital tools & services" },
  { id: "clothing", label: "Clothing Store", tagline: "Craig's own designs & editions" },
  { id: "quick", label: "Quick Sales", tagline: "Discount deals, fast" },
  { id: "gaming", label: "Gaming Hub", tagline: "Gaming PCs & gear" },
];

function sectionOf(p: Product): Section {
  const s = (p.section ?? "apps").toLowerCase();
  return s === "clothing" || s === "gaming" ? (s as Section) : "apps";
}
function imagesOf(p: Product): string[] {
  const extra = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
  const all = [p.image_url, ...extra.filter((i) => i !== p.image_url)];
  return all.length ? all : ["/images/placeholder.jpg"];
}
function pad(n: number) {
  return String(n).padStart(2, "0");
}
function getVisitorId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem("bfs_visitor_id");
  if (!id) {
    id = `v_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem("bfs_visitor_id", id);
  }
  return id;
}

// Logo lockup: mark + D3LTA extra-bold + STORE lighter (Craig's pick).
function Logo({ dark = false, small = false }: { dark?: boolean; small?: boolean }) {
  return (
    <span className="flex items-center gap-1.5" aria-label="D3LTASTORE">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/d3lta-mark.png"
        alt=""
        width={40}
        height={37}
        className={`${small ? "h-7" : "h-9"} w-auto ${dark ? "invert" : "dark:invert"}`}
      />
      <span className={`${small ? "text-base" : "text-lg sm:text-xl"} tracking-tight ${dark ? "text-white" : "text-black dark:text-white"}`}>
        <span className="font-black">D3LTA</span>
        <span className="font-light">STORE</span>
      </span>
    </span>
  );
}

// Shelf scroll positions survive re-renders/remounts (nested Shelf
// remounts when Storefront re-renders, which used to reset scrollLeft
// to 0 — shelves "spun back" while sliding, Craig 2026-12-15).
const shelfScrollLeft = new Map<string, number>();

// Isolated 1s countdown: previously `now` ticked in Storefront every
// second, remounting nested Shelf/ProductCard and snapping shelves back.
function AnnouncementBar() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000); // Friday flip only; countdown ticks in AnnouncementBar
    return () => clearInterval(t);
  }, []);
  const friday = isFridayLagos(now);
  const c = countdownParts(nextFridayLagos(now), now);
  return (
    <div className="bg-lime px-3 py-2 text-center text-[12px] font-black tracking-wide text-black sm:text-[13px]">
      {friday
        ? "🔥 FRIDAY DISCOUNT PRICES ARE LIVE — TODAY ONLY"
        : `Open every day · Friday discount prices drop in ${c.days}d ${pad(c.hours)}h ${pad(c.minutes)}m ${pad(c.seconds)}s`}
    </div>
  );
}

// Isolated ads carousel: its 5s slide timer no longer re-renders Storefront.
function AdsCarousel({ ads }: { ads: Ad[] }) {
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    if (ads.length <= 1) return;
    const t = setInterval(() => setSlide((v) => (v + 1) % ads.length), 5000);
    return () => clearInterval(t);
  }, [ads.length]);
  if (!ads.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 pt-4" aria-label="Promotions">
      <div className="relative overflow-hidden rounded-3xl">
        {ads.map((a, i) => (
          <div key={a.id} className={i === slide ? "block" : "hidden"}>
            {a.link_url ? (
              <a href={a.link_url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.image_url} alt={a.title || "Promotion"} width={1200} height={675} draggable={false} className="aspect-[16/9] w-full object-cover sm:aspect-[16/6]" />
              </a>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.image_url} alt={a.title || "Promotion"} width={1200} height={675} draggable={false} className="aspect-[16/9] w-full object-cover sm:aspect-[16/6]" />
            )}
          </div>
        ))}
        {ads.length > 1 && (
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {ads.map((a, i) => (
              <button key={a.id} onClick={() => setSlide(i)} aria-label={`Promotion ${i + 1}`}
                className={`h-2 rounded-full transition-all ${i === slide ? "w-6 bg-lime" : "w-2 bg-white/60"}`} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default function Storefront() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [view, setView] = useState<View>("home");
  const [section, setSection] = useState<Section>("apps");
  const [edition, setEdition] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [searchFocus, setSearchFocus] = useState(false);
  const [sort, setSort] = useState<"featured" | "price-low" | "price-high" | "newest" | "discount">("featured");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [detail, setDetail] = useState<Product | null>(null);
  const [detailImg, setDetailImg] = useState(0);
  const [detailSize, setDetailSize] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const [sizeGuide, setSizeGuide] = useState(false);
  const [loadingItem, setLoadingItem] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | null>(null);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [dark, setDark] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [visitorId, setVisitorId] = useState("");
  const [installPrompt, setInstallPrompt] = useState<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any

  // Auth / profile
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileDp, setProfileDp] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginCode, setLoginCode] = useState("");
  const [loginMsg, setLoginMsg] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);

  // Checkout / orders / forms
  const [checkoutName, setCheckoutName] = useState("");
  const [checkoutPhone, setCheckoutPhone] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [payMethod, setPayMethod] = useState<PayMethod>("whatsapp");
  const [lagosLifeOn, setLagosLifeOn] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<{
    id: string;
    items: { name: string; qty: number; price_kobo: number; size?: string | null; lagos_life_price?: string | null }[];
    total_kobo: number;
    customer_name: string;
    payMethod: PayMethod;
  } | null>(null);
  const [lookupInput, setLookupInput] = useState("");
  const [lookupMsg, setLookupMsg] = useState("");
  const [lookupOrders, setLookupOrders] = useState<LookupOrder[]>([]);
  const [myOrders, setMyOrders] = useState<LookupOrder[]>([]);
  const [reviewName, setReviewName] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewMsg, setReviewMsg] = useState("");
  const [reqName, setReqName] = useState("");
  const [reqContact, setReqContact] = useState("");
  const [reqDetails, setReqDetails] = useState("");
  const [reqMsg, setReqMsg] = useState("");
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterMsg, setNewsletterMsg] = useState("");

  const friday = isFridayLagos(now);
  const priceOf = useCallback((p: Product) => effectivePriceKobo(p, friday), [friday]);

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2600);
  }

  // ---- theme ----
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  function toggleDark() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("deltastore_theme", next ? "dark" : "light");
    } catch { /* ignore */ }
  }

  // ---- data loading ----
  const loadAll = useCallback(async () => {
    try {
      const [pr, rv, ad, st] = await Promise.all([
        fetch("/api/products").then((r) => r.json()).catch(() => ({})),
        fetch("/api/reviews").then((r) => r.json()).catch(() => ({})),
        fetch("/api/ads").then((r) => r.json()).catch(() => ({})),
        fetch("/api/settings").then((r) => r.json()).catch(() => ({})),
      ]);
      if (pr.products) setProducts(pr.products);
      if (rv.reviews) setReviews(rv.reviews);
      if (ad.ads) setAds(ad.ads);
      setLagosLifeOn(!!st.settings?.lagos_life?.enabled);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    setVisitorId(getVisitorId());
    if (new URLSearchParams(window.location.search).get("login")) setView("login");
    loadAll();
    try {
      const savedCart = localStorage.getItem("deltastore_cart_v2");
      if (savedCart) setCart(JSON.parse(savedCart));
      else {
        const old = localStorage.getItem("bfs_cart");
        if (old) {
          const obj = JSON.parse(old) as Record<string, number>;
          setCart(Object.entries(obj).map(([id, qty]) => ({ id, size: null, qty })));
        }
      }
      setWishlist(JSON.parse(localStorage.getItem("deltastore_wishlist") || "[]"));
      setRecent(JSON.parse(localStorage.getItem("deltastore_recent") || "[]"));
    } catch { /* ignore */ }
    const t = setInterval(() => setNow(new Date()), 60000); // Friday flip only; countdown ticks in AnnouncementBar
    const onScroll = () => setShowTop(window.scrollY > 700);
    window.addEventListener("scroll", onScroll, { passive: true });
    const onInstall = (e: Event) => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener("beforeinstallprompt", onInstall);
    return () => {
      clearInterval(t);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("beforeinstallprompt", onInstall);
    };
  }, [loadAll]);

  useEffect(() => {
    try { localStorage.setItem("deltastore_cart_v2", JSON.stringify(cart)); } catch { /* ignore */ }
  }, [cart]);
  useEffect(() => {
    try { localStorage.setItem("deltastore_wishlist", JSON.stringify(wishlist)); } catch { /* ignore */ }
  }, [wishlist]);

  // ---- auth ----
  const syncProfile = useCallback(async (email: string, justSignedIn = false) => {
    try {
      const { data } = await supabase.from("bfs_profiles").select("*").eq("email", email).maybeSingle();
      if (data) {
        setProfileName(data.name || "");
        setProfileDp(data.dp_url || "");
        if (Array.isArray(data.wishlist) && data.wishlist.length) setWishlist(data.wishlist);
        if (justSignedIn && !data.welcomed) void sendWelcome(email, data.name || "");
      } else {
        await supabase.from("bfs_profiles").insert({ email });
        if (justSignedIn) void sendWelcome(email, "");
      }
    } catch { /* profile table optional — store still works */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sendWelcome(email: string, name: string) {
    try {
      if (localStorage.getItem(`deltastore_welcome_${email}`)) return;
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess.session?.access_token;
      if (!accessToken) return; // not signed in yet — never send before login
      const r = await fetch("/api/welcome", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ email, name }),
      });
      const j = await r.json().catch(() => ({}));
      if (j.sent || j.alreadyWelcomed) {
        try { localStorage.setItem(`deltastore_welcome_${email}`, "1"); } catch { /* ignore */ }
      }
    } catch { /* welcome mail is best-effort */ }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const email = data.session?.user?.email ?? null;
      setUserEmail(email);
      setAuthReady(true);
      if (email) void syncProfile(email);
    }).catch(() => setAuthReady(true));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const email = session?.user?.email ?? null;
      setUserEmail(email);
      setAuthReady(true);
      if (email) {
        // Welcome mail only after a fresh successful login (OTP verify or
        // magic-link session), never on email submit / page load alone.
        void syncProfile(email, event === "SIGNED_IN");
        setView((v) => (v === "login" ? "shop" : v));
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [syncProfile]);

  async function sendLoginLink() {
    const email = loginEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLoginMsg("Enter a valid Gmail address.");
      return;
    }
    setLoginBusy(true);
    setLoginMsg("");
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    setLoginBusy(false);
    if (error) {
      setLoginMsg(error.message);
      return;
    }
    setCodeSent(true);
    setLoginMsg("Check your Gmail — tap the sign-in link, or type the code from the mail below.");
  }

  async function verifyLoginCode() {
    const email = loginEmail.trim().toLowerCase();
    const token = loginCode.trim();
    if (!token) { setLoginMsg("Type the code from your mail."); return; }
    setLoginBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    setLoginBusy(false);
    if (error) { setLoginMsg(error.message); return; }
    showToast("Welcome to D3LTASTORE 🎉");
    setView("shop");
  }

  async function signOut() {
    await supabase.auth.signOut().catch(() => null);
    setUserEmail(null);
    setView("home");
    showToast("Signed out. See you soon!");
  }

  function requireLogin(action: string): boolean {
    if (userEmail) return true;
    showToast(`Sign in with your Gmail to ${action}.`);
    setView("login");
    window.scrollTo({ top: 0, behavior: "smooth" });
    return false;
  }

  // ---- catalogue derivations ----
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const sectionProducts = useCallback(
    (s: Section) =>
      s === "quick"
        ? products.filter((p) => hasFridayDiscount(p))
        : products.filter((p) => sectionOf(p) === s),
    [products]
  );
  const editions = useMemo(() => {
    const set = new Set<string>();
    let hasNormal = false;
    for (const p of sectionProducts("clothing")) {
      if (p.edition?.trim()) set.add(p.edition.trim());
      else hasNormal = true;
    }
    return ["All", ...Array.from(set), ...(hasNormal ? ["Normal Designs"] : [])];
  }, [sectionProducts]);
  const shopCategories = useMemo(
    () => ["All", ...Array.from(new Set(sectionProducts(section).map((p) => p.category)))],
    [section, sectionProducts]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = sectionProducts(section).filter((p) => {
      if (section === "clothing" && edition !== "All") {
        if (edition === "Normal Designs") { if (p.edition?.trim()) return false; }
        else if ((p.edition ?? "").trim() !== edition) return false;
      }
      if (categoryFilter !== "All" && p.category !== categoryFilter) return false;
      if (q && !`${p.name} ${p.category} ${p.description} ${p.edition ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const disc = (p: Product) =>
      p.price_kobo && p.normal_price_kobo ? 1 - p.price_kobo / p.normal_price_kobo : 0;
    list = [...list].sort((a, b) => {
      if (sort === "price-low") return (priceOf(a) ?? 1e15) - (priceOf(b) ?? 1e15);
      if (sort === "price-high") return (priceOf(b) ?? 0) - (priceOf(a) ?? 0);
      if (sort === "newest") return String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
      if (sort === "discount") return disc(b) - disc(a);
      return a.sort_order - b.sort_order;
    });
    return list;
  }, [section, edition, categoryFilter, search, sort, sectionProducts, priceOf]);

  // Clothing/Gaming show Coming Soon until Craig uploads items there.
  const sectionComingSoon =
    (section === "clothing" || section === "gaming") &&
    sectionProducts(section).length === 0;

  const trending = useMemo(
    () => [...products].filter((p) => hasFridayDiscount(p)).slice(0, 10),
    [products]
  );
  const newArrivals = useMemo(
    () => [...products].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""))).slice(0, 10),
    [products]
  );
  const recentProducts = useMemo(
    () => recent.map((id) => productById.get(id)).filter(Boolean) as Product[],
    [recent, productById]
  );
  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    return products.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6);
  }, [search, products]);
  const avgRating = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  // ---- cart ----
  const cartDetailed = cart
    .map((e) => ({ ...e, product: productById.get(e.id) }))
    .filter((e) => e.product && priceOf(e.product) !== null);
  const cartCount = cartDetailed.reduce((s, e) => s + e.qty, 0);
  const cartTotal = cartDetailed.reduce((s, e) => s + (priceOf(e.product!) ?? 0) * e.qty, 0);
  const cartNormalTotal = cartDetailed.reduce(
    (s, e) => s + (e.product!.normal_price_kobo ?? priceOf(e.product!) ?? 0) * e.qty, 0
  );
  const cartSavings = Math.max(0, cartNormalTotal - cartTotal);
  const cartLagos = cartDetailed.filter((e) => (e.product!.lagos_life_price ?? "").trim());
  // Lagos Life is Friday-only (Africa/Lagos): no trace on other days.
  const lagosOffered = friday && lagosLifeOn && cartLagos.length > 0;
  const qtyInCart = (id: string) => cart.filter((e) => e.id === id).reduce((s, e) => s + e.qty, 0);

  function addToCart(p: Product, size: string | null = null) {
    if (!requireLogin("shop")) return;
    if (priceOf(p) === null) { showToast("Price not set yet for this item."); return; }
    const sizes = Array.isArray(p.sizes) ? p.sizes : [];
    if (sizes.length && !size) { openDetail(p); showToast("Pick your size first."); return; }
    setCart((c) => {
      const i = c.findIndex((e) => e.id === p.id && e.size === size);
      if (i >= 0) {
        const next = [...c];
        next[i] = { ...next[i], qty: Math.min(99, next[i].qty + 1) };
        return next;
      }
      return [...c, { id: p.id, size, qty: 1 }];
    });
    showToast(`Added ${p.name}${size ? ` (Size ${size})` : ""} to cart 🛒`);
  }
  function setEntryQty(index: number, qty: number) {
    setCart((c) => {
      const next = [...c];
      if (qty <= 0) next.splice(index, 1);
      else next[index] = { ...next[index], qty: Math.min(99, qty) };
      return next;
    });
  }
  function toggleWish(id: string) {
    setWishlist((w) => {
      const next = w.includes(id) ? w.filter((x) => x !== id) : [...w, id];
      showToast(w.includes(id) ? "Removed from wishlist" : "Saved to wishlist ❤️");
      if (userEmail) {
        void supabase.from("bfs_profiles").upsert({ email: userEmail, wishlist: next });
      }
      return next;
    });
  }
  function openDetail(p: Product) {
    setLoadingItem(true);
    window.setTimeout(() => {
      setDetail(p);
      setDetailImg(0);
      setDetailSize(null);
      setZoom(false);
      setLoadingItem(false);
      setRecent((r) => {
        const next = [p.id, ...r.filter((x) => x !== p.id)].slice(0, 10);
        try { localStorage.setItem("deltastore_recent", JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    }, 450);
  }
  async function shareProduct(p: Product) {
    const text = `${p.name} — ${priceOf(p) !== null ? formatNaira(priceOf(p)!) : ""} on D3LTASTORE`;
    const url = "https://d3ltastore.vercel.app/";
    try {
      if (navigator.share) await navigator.share({ title: p.name, text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        showToast("Link copied — share it anywhere 🔗");
      }
    } catch { /* user cancelled */ }
  }

  async function placeOrder() {
    setCheckoutError("");
    if (!requireLogin("order")) return;
    if (!cartDetailed.length) { setCheckoutError("Your cart is empty."); return; }
    setPlacingOrder(true);
    try {
      const r = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cartDetailed.map((e) => ({ product_id: e.id, qty: e.qty, size: e.size })),
          customer_name: checkoutName || profileName,
          customer_phone: checkoutPhone,
          customer_email: userEmail,
          visitor_id: visitorId,
        }),
      });
      const j = await r.json();
      if (!r.ok) { setCheckoutError(j.error || "Could not place the order."); return; }
      setOrderSuccess({ id: j.order.id, items: j.order.items, total_kobo: j.order.total_kobo, customer_name: j.order.customer_name, payMethod: lagosOffered ? payMethod : "whatsapp" });
      setCart([]);
      setCartOpen(false);
    } catch {
      setCheckoutError("Could not place the order. Please try again.");
    } finally {
      setPlacingOrder(false);
    }
  }

  const loadMyOrders = useCallback(async () => {
    if (!userEmail) return;
    try {
      const r = await fetch(`/api/orders/lookup?email=${encodeURIComponent(userEmail)}`);
      const j = await r.json();
      if (j.orders) setMyOrders(j.orders);
    } catch { /* ignore */ }
  }, [userEmail]);
  useEffect(() => { void loadMyOrders(); }, [loadMyOrders, view]);

  async function lookupOrder() {
    const q = lookupInput.trim();
    setLookupMsg(""); setLookupOrders([]);
    if (!q) { setLookupMsg("Enter your order ID or WhatsApp number."); return; }
    const digits = q.replace(/\D/g, "");
    const isPhone = digits.length >= 10 && !q.startsWith("ord_");
    try {
      const r = await fetch(isPhone ? `/api/orders/lookup?phone=${encodeURIComponent(q)}` : `/api/orders/lookup?order_id=${encodeURIComponent(q)}`);
      const j = await r.json();
      if (!r.ok) { setLookupMsg(j.error || "Could not look up your order."); return; }
      if (!j.orders?.length) { setLookupMsg("No order found for that. Check and try again."); return; }
      setLookupOrders(j.orders);
    } catch { setLookupMsg("Could not look up your order. Please try again."); }
  }

  async function submitReview() {
    try {
      const r = await fetch("/api/reviews", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author: reviewName || profileName || "Customer", rating: reviewRating, text: reviewText }),
      });
      const j = await r.json();
      if (!r.ok) { setReviewMsg(j.error || "Could not post your review."); return; }
      setReviewText(""); setReviewMsg("Thank you! Your review is live ⭐");
      loadAll();
    } catch { setReviewMsg("Could not post your review."); }
  }
  async function submitRequest() {
    try {
      const r = await fetch("/api/requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: reqName, contact: reqContact, details: reqDetails }),
      });
      const j = await r.json();
      if (!r.ok) { setReqMsg(j.error || "Could not send your request."); return; }
      setReqName(""); setReqContact(""); setReqDetails("");
      setReqMsg("Sent! We will get back to you on WhatsApp.");
    } catch { setReqMsg("Could not send your request."); }
  }
  function submitNewsletter() {
    const email = newsletterEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setNewsletterMsg("Enter a valid Gmail."); return; }
    setLoginEmail(email);
    setNewsletterMsg("One tap left — sign in and you're in the club 🎉");
    setView("login");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveProfile() {
    if (!userEmail) return;
    const { error } = await supabase.from("bfs_profiles").upsert({
      email: userEmail, name: profileName.trim(), dp_url: profileDp, wishlist,
      updated_at: new Date().toISOString(),
    });
    showToast(error ? "Could not save profile." : "Profile saved ✓");
  }
  function onDpFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 400;
        const canvas = document.createElement("canvas");
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        setProfileDp(canvas.toDataURL("image/jpeg", 0.82));
        showToast("DP ready — tap Save profile ✓");
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function goSection(s: Section) {
    setSection(s);
    setEdition("All");
    setCategoryFilter("All");
    if (!requireLogin("shop")) return;
    setView("shop");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function goView(v: View) {
    if ((v === "shop" || v === "profile" || v === "orders") && !userEmail && v !== "orders") {
      if (!requireLogin(v === "profile" ? "see your profile" : "shop")) return;
    }
    setView(v);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Mac traffic lights: red = close/go home, yellow = minimize header,
  // green = maximize (fullscreen toggle).
  function trafficRed() {
    if (detail) { setDetail(null); return; }
    if (cartOpen) { setCartOpen(false); return; }
    setView("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function trafficYellow() {
    setMinimized((m) => !m);
    showToast(minimized ? "Header restored" : "Minimized — tap yellow again to restore");
  }
  async function trafficGreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      showToast("Fullscreen is not available in this browser.");
    }
  }

  const heroProduct = products[0];
  const inputCls = "w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm text-black outline-none focus:border-black dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:focus:border-lime";
  const chipCls = (active: boolean) =>
    `shrink-0 rounded-full px-4 py-2 text-xs font-bold transition sm:text-sm ${active ? "bg-black text-white dark:bg-lime dark:text-black" : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"}`;

  function PriceBlock({ p, big = false }: { p: Product; big?: boolean }) {
    const price = priceOf(p);
    const discount = hasFridayDiscount(p)
      ? Math.round((1 - p.price_kobo! / p.normal_price_kobo!) * 100)
      : null;
    if (price === null) return <p className="text-sm font-bold text-neutral-500">Price coming soon</p>;
    return (
      <div>
        <div className="flex flex-wrap items-baseline gap-1.5">
          <span className={`${big ? "text-3xl" : "text-[15px]"} font-black ${friday && discount ? "text-green-700 dark:text-lime" : ""}`}>
            {formatNaira(price)}
          </span>
          {discount !== null && !friday && (
            <span className="rounded-full bg-lime px-2 py-0.5 text-[10px] font-black text-black">
              Friday {formatNaira(p.price_kobo!)} (−{discount}%)
            </span>
          )}
          {discount !== null && friday && (
            <span className="text-xs text-neutral-400 line-through">{formatNaira(p.normal_price_kobo!)}</span>
          )}
        </div>
        {friday && lagosLifeOn && (p.lagos_life_price ?? "").trim() && (
          <p className="mt-1 inline-block rounded-full bg-lime/70 px-2 py-0.5 text-[11px] font-bold text-black">
            Lagos Life: {p.lagos_life_price!.trim()}
          </p>
        )}
      </div>
    );
  }

  function ProductCard({ p, className = "" }: { p: Product; className?: string }) {
    const imgs = imagesOf(p);
    const [imgIdx, setImgIdx] = useState(0);
    const wished = wishlist.includes(p.id);
    const discount = hasFridayDiscount(p)
      ? Math.round((1 - p.price_kobo! / p.normal_price_kobo!) * 100)
      : null;
    const animateOnce = !animatedProductIds.has(p.id);
    if (animateOnce) animatedProductIds.add(p.id);
    return (
      <article className={`card-lift ${animateOnce ? "anim-fade-up" : ""} ${className}`}>
        <div className="relative overflow-hidden rounded-2xl bg-neutral-100 dark:bg-neutral-900">
          <button onClick={() => openDetail(p)} className="block w-full text-left" aria-label={`View ${p.name}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imgs[imgIdx]} alt={p.name} width={480} height={600} loading="lazy" decoding="async" draggable={false}
              className="zoomable aspect-[4/5] w-full object-cover" />
          </button>
          {discount !== null && (
            <span className="absolute left-2 top-2 rounded-full bg-lime px-2 py-1 text-[11px] font-black text-black">−{discount}%</span>
          )}
          {p.stock !== null && p.stock !== undefined && p.stock <= 0 && (
            <span className="absolute left-2 top-9 rounded-full bg-red-600 px-2 py-1 text-[11px] font-black text-white">Sold out</span>
          )}
          {p.stock !== null && p.stock !== undefined && p.stock > 0 && p.stock <= 5 && (
            <span className="absolute left-2 top-9 rounded-full bg-orange-500 px-2 py-1 text-[11px] font-black text-white">Only {p.stock} left</span>
          )}
          <button onClick={() => toggleWish(p.id)} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
            className={`absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full text-lg shadow transition ${wished ? "bg-red-500 text-white" : "bg-white/90 text-neutral-700 hover:scale-110"}`}>
            {wished ? "♥" : "♡"}
          </button>
          {imgs.length > 1 && (
            <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
              {imgs.map((_, i) => (
                <button key={i} onClick={() => setImgIdx(i)} aria-label={`View ${i === 0 ? "front" : i === 1 ? "back" : `image ${i + 1}`}`}
                  className={`h-2 w-2 rounded-full ${i === imgIdx ? "bg-lime" : "bg-white/70"}`} />
              ))}
            </div>
          )}
          {imgs.length > 1 && (
            <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">
              {imgIdx === 0 ? "Front" : imgIdx === 1 ? "Back" : `View ${imgIdx + 1}`}
            </span>
          )}
        </div>
        <button onClick={() => openDetail(p)} className="mt-2 block text-left">
          <h3 className="text-sm font-bold leading-snug">{p.name}</h3>
        </button>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {sectionOf(p) === "clothing" && p.edition?.trim() ? `${p.edition.trim()} · ` : ""}{p.category}
          {avgRating && <> · <span className="font-bold text-amber-500">★ {avgRating}</span></>}
        </p>
        <div className="mt-1"><PriceBlock p={p} /></div>
        <button onClick={() => addToCart(p)}
          className="mt-2 w-full rounded-full bg-black py-2 text-xs font-bold text-white transition hover:bg-neutral-800 active:scale-[.98] dark:bg-white dark:text-black dark:hover:bg-lime">
          {qtyInCart(p.id) > 0 ? `Add another (${qtyInCart(p.id)} in cart)` : "Add to cart"}
        </button>
      </article>
    );
  }

  function Shelf({ title, items, action }: { title: string; items: Product[]; action?: () => void }) {
    const rowRef = useRef<HTMLDivElement | null>(null);
    if (!items.length) return null;
    const scrollByPage = (dir: 1 | -1) => {
      const el = rowRef.current;
      if (el) el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: "smooth" });
    };
    return (
      <section className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="text-2xl font-black tracking-tight sm:text-3xl">{title}</h2>
          <div className="flex shrink-0 items-center gap-2">
            {action && <button onClick={action} className="text-sm font-bold underline">See all</button>}
            <button onClick={() => scrollByPage(-1)} aria-label={`Scroll ${title} left`}
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-neutral-300 font-black transition hover:bg-black hover:text-white dark:border-neutral-700 dark:hover:bg-lime dark:hover:text-black sm:flex">‹</button>
            <button onClick={() => scrollByPage(1)} aria-label={`Scroll ${title} right`}
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-neutral-300 font-black transition hover:bg-black hover:text-white dark:border-neutral-700 dark:hover:bg-lime dark:hover:text-black sm:flex">›</button>
          </div>
        </div>
        <div
          ref={(el) => {
            rowRef.current = el;
            // Restore position after any remount so sliding never spins back.
            if (el && Math.abs(el.scrollLeft - (shelfScrollLeft.get(title) ?? 0)) > 1) {
              el.scrollLeft = shelfScrollLeft.get(title) ?? 0;
            }
          }}
          onScroll={(e) => shelfScrollLeft.set(title, e.currentTarget.scrollLeft)}
          className="shelf-scroll no-scrollbar -mx-4 flex gap-4 px-4 pb-2"
        >
          {items.map((p) => <ProductCard key={p.id} p={p} className="w-[160px] shrink-0 snap-start sm:w-[200px]" />)}
        </div>
      </section>
    );
  }

  function OrderCard({ o }: { o: LookupOrder }) {
    const steps = ["placed", "confirmed", "delivered"];
    const idx = Math.max(0, steps.indexOf(o.status));
    return (
      <div className="anim-fade-up mt-4 rounded-3xl border border-neutral-200 p-5 dark:border-neutral-800">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-black">Order {o.id}</p>
            <p className="text-xs text-neutral-500">{new Date(o.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</p>
          </div>
          <span className="shrink-0 rounded-full bg-lime px-3 py-1 text-[11px] font-black capitalize text-black">{o.status}</span>
        </div>
        {o.status !== "cancelled" && (
          <div className="mt-4 flex items-center" aria-label={`Order status: ${o.status}`}>
            {steps.map((s, i) => (
              <div key={s} className="flex flex-1 items-center last:flex-none">
                <div className="flex flex-col items-center">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${i <= idx ? "bg-lime text-black" : "bg-neutral-200 text-neutral-500 dark:bg-neutral-800"}`}>{i < idx ? "✓" : i + 1}</span>
                  <span className="mt-1 text-[10px] font-bold capitalize text-neutral-500">{s}</span>
                </div>
                {i < steps.length - 1 && <span className={`mx-1 mb-4 h-1 flex-1 rounded-full ${i < idx ? "bg-lime" : "bg-neutral-200 dark:bg-neutral-800"}`} />}
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 space-y-1 border-t border-neutral-100 pt-3 dark:border-neutral-800">
          {o.items.map((it, i) => (
            <div key={i} className="flex justify-between gap-2 text-sm">
              <span className="font-semibold">{it.name}{it.size ? ` (Size ${it.size})` : ""} × {it.qty}</span>
              <span className="shrink-0 font-bold">{formatNaira(it.price_kobo * it.qty)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex justify-between border-t border-neutral-100 pt-3 text-sm font-black dark:border-neutral-800">
          <span>Total</span><span>{formatNaira(o.total_kobo)}</span>
        </div>
        <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hello Deltastore! I have a question about my order ${o.id}.`)}`}
          target="_blank" rel="noreferrer" className="mt-3 block rounded-full bg-[#25D366] py-2.5 text-center text-sm font-black text-white">
          Ask about this order on WhatsApp
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent pb-28 text-ink dark:text-neutral-50">
      {/* Announcement bar */}
      <AnnouncementBar />

      {/* Header: Mac traffic lights + logo lockup + search + actions */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
          <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Window controls">
            <button onClick={trafficRed} title="Close / go home" aria-label="Close — go home"
              className="h-3.5 w-3.5 rounded-full bg-[#FF5F57] shadow-inner transition hover:scale-125" />
            <button onClick={trafficYellow} title="Minimize header" aria-label="Minimize header"
              className="h-3.5 w-3.5 rounded-full bg-[#FEBC2E] shadow-inner transition hover:scale-125" />
            <button onClick={trafficGreen} title="Maximize (fullscreen)" aria-label="Maximize — fullscreen"
              className="h-3.5 w-3.5 rounded-full bg-[#28C840] shadow-inner transition hover:scale-125" />
          </div>
          <button onClick={() => goView("home")} className="shrink-0" aria-label="D3LTASTORE home">
            <Logo />
          </button>
          <div className="relative ml-auto hidden min-w-0 flex-1 sm:block sm:max-w-md">
            <div className="flex items-center overflow-hidden rounded-full border border-neutral-300 bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900">
              <span className="pl-3 text-neutral-400" aria-hidden>⌕</span>
              <input value={search} onChange={(e) => setSearch(e.target.value)}
                onFocus={() => setSearchFocus(true)} onBlur={() => setTimeout(() => setSearchFocus(false), 200)}
                onKeyDown={(e) => { if (e.key === "Enter") goView("shop"); }}
                placeholder="Search apps, clothing, gaming…" aria-label="Search products"
                className="w-full bg-transparent px-2 py-2 text-sm outline-none" />
              {search && <button onClick={() => setSearch("")} className="px-2 font-bold text-neutral-500" aria-label="Clear search">×</button>}
            </div>
            {searchFocus && suggestions.length > 0 && (
              <div className="anim-pop absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
                {suggestions.map((p) => (
                  <button key={p.id} onClick={() => openDetail(p)}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image_url} alt="" width={36} height={36} className="h-9 w-9 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{p.name}</span>
                      <span className="block text-xs text-neutral-500">{p.category}</span>
                    </span>
                    <span className="text-sm font-black">{priceOf(p) !== null ? formatNaira(priceOf(p)!) : ""}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:ml-0">
            <button onClick={toggleDark} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              className="flex h-10 w-10 items-center justify-center rounded-full text-lg transition hover:bg-neutral-100 dark:hover:bg-neutral-800">
              {dark ? "☀️" : "🌙"}
            </button>
            <button onClick={() => goView("profile")} aria-label="Profile"
              className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full transition hover:bg-neutral-100 dark:hover:bg-neutral-800">
              {profileDp ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profileDp} alt="Your profile" width={36} height={36} className="h-9 w-9 rounded-full object-cover" />
              ) : <span className="text-lg">👤</span>}
            </button>
            <button onClick={() => { if (requireLogin("see your cart")) setCartOpen(true); }} aria-label="Cart"
              className="relative flex h-10 w-10 items-center justify-center rounded-full text-lg transition hover:bg-neutral-100 dark:hover:bg-neutral-800">
              🛒
              {cartCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-lime px-1 text-[11px] font-black text-black">{cartCount}</span>
              )}
            </button>
          </div>
        </div>
        {/* Mobile search */}
        {!minimized && (
          <div className="px-3 pb-2 sm:hidden">
            <div className="flex items-center overflow-hidden rounded-full border border-neutral-300 bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900">
              <span className="pl-3 text-neutral-400" aria-hidden>⌕</span>
              <input value={search} onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") goView("shop"); }}
                placeholder="Search D3LTASTORE…" aria-label="Search products"
                className="w-full bg-transparent px-2 py-2 text-sm outline-none" />
            </div>
          </div>
        )}
        {/* Top category options — before any products (Nike-style) */}
        {!minimized && (
          <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2 no-scrollbar sm:justify-center" aria-label="Store sections">
            {SECTIONS.map((s) => (
              <button key={s.id} onClick={() => goSection(s.id)}
                className={`shrink-0 border-b-[3px] px-3 py-1.5 text-sm font-bold transition sm:text-[15px] ${
                  view === "shop" && section === s.id
                    ? "border-lime text-black dark:text-white"
                    : "border-transparent text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
                }`}>
                {s.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* ================= HOME ================= */}
      {view === "home" && (
        <>
          <AdsCarousel ads={ads} />

          {/* Full-screen hero */}
          <section className="relative mt-4 overflow-hidden bg-black text-white">
            {heroProduct && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={heroProduct.image_url} alt="" aria-hidden width={1600} height={1000}
                className="absolute inset-0 h-full w-full object-cover opacity-45" />
            )}
            <div className="relative mx-auto flex min-h-[72vh] max-w-7xl flex-col items-center justify-center px-4 py-20 text-center">
              <span className="rounded-full bg-lime px-3 py-1 text-xs font-black tracking-widest text-black">
                {friday ? "FRIDAY DISCOUNTS LIVE 🔥" : "OPEN EVERY DAY"}
              </span>
              <h1 className="mt-5 max-w-4xl text-5xl font-black uppercase leading-[.95] tracking-tight sm:text-7xl">
                Style.<br />Tools. Gaming.<br /><span className="text-lime">Redefined.</span>
              </h1>
              <p className="mt-5 max-w-xl text-sm text-neutral-200 sm:text-base">
                Apps &amp; tools, Craig&apos;s own clothing designs and a full Gaming Hub — one store,
                open every day, with discount prices every Friday.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <button onClick={() => goSection("clothing")}
                  className="rounded-full bg-white px-8 py-3.5 text-sm font-black text-black transition hover:bg-lime active:scale-95">
                  Shop Clothing
                </button>
                <button onClick={() => goSection("quick")}
                  className="rounded-full bg-lime px-8 py-3.5 text-sm font-black text-black transition hover:bg-white active:scale-95">
                  Quick Sales
                </button>
              </div>
              {!userEmail && authReady && (
                <button onClick={() => goView("login")} className="mt-5 text-sm font-bold text-white underline underline-offset-4">
                  Sign in with Gmail to shop →
                </button>
              )}
              {avgRating && <p className="mt-6 text-xs font-bold text-neutral-300">★ {avgRating} from {reviews.length} customer reviews</p>}
            </div>
          </section>

          {/* Editorial section tiles */}
          <section className="mx-auto max-w-7xl px-4 py-10">
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Shop the store</h2>
            <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {SECTIONS.map((s) => {
                const items = sectionProducts(s.id);
                const img = items[0]?.image_url;
                return (
                  <button key={s.id} onClick={() => goSection(s.id)}
                    className="group relative overflow-hidden rounded-3xl bg-neutral-900 text-left text-white">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt={s.label} width={600} height={750} loading="lazy"
                        className="aspect-[4/5] w-full object-cover opacity-70 transition duration-500 group-hover:scale-105 group-hover:opacity-90" />
                    ) : (
                      <span className="flex aspect-[4/5] w-full items-center justify-center bg-gradient-to-br from-neutral-800 to-black text-5xl">
                        {s.id === "clothing" ? "👕" : s.id === "gaming" ? "🎮" : s.id === "quick" ? "⚡" : "📱"}
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 p-4">
                      <span className="block text-lg font-black leading-tight sm:text-xl">{s.label}</span>
                      <span className="block text-xs text-neutral-300">{s.tagline}</span>
                      <span className="mt-2 inline-block rounded-full bg-white px-4 py-1.5 text-xs font-black text-black transition group-hover:bg-lime">
                        {(s.id === "clothing" || s.id === "gaming") && items.length === 0 && !loadingProducts ? "Coming Soon" : `Shop${items.length ? ` · ${items.length}` : ""}`}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {loadingProducts ? (
            <section className="mx-auto max-w-7xl px-4 py-6" aria-label="Loading products">
              <div className="skeleton h-8 w-48 rounded-xl" />
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i}><div className="skeleton aspect-[4/5] rounded-2xl" /><div className="skeleton mt-2 h-4 rounded" /><div className="skeleton mt-1 h-4 w-2/3 rounded" /></div>
                ))}
              </div>
            </section>
          ) : (
            <>
              <Shelf title="Trending Now 🔥" items={trending} action={() => goSection("quick")} />
              <Shelf title="New Arrivals" items={newArrivals} action={() => goSection("apps")} />
              <Shelf title="Recently Viewed" items={recentProducts} />
              {wishlist.length > 0 && (
                <Shelf title="Your Wishlist ❤️" items={wishlist.map((id) => productById.get(id)).filter(Boolean) as Product[]} />
              )}
            </>
          )}

          {/* How it works */}
          <section className="mx-auto max-w-7xl px-4 py-10">
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">How it works</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                { n: "1", t: "Sign in & pick", d: "Sign in with your Gmail, choose apps, clothing or gaming gear, pick your size." },
                { n: "2", t: "Pay on WhatsApp", d: friday && lagosLifeOn ? "Place your order and confirm payment with Craig on WhatsApp — or Lagos Life money." : "Place your order and confirm payment with Craig on WhatsApp." },
                { n: "3", t: "Receive it", d: "Digital items delivered fast; clothing & gaming arranged with you in the chat." },
              ].map((s) => (
                <div key={s.n} className="rounded-3xl border border-neutral-200 p-6 dark:border-neutral-800">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-lime text-base font-black text-black">{s.n}</span>
                  <h3 className="mt-3 font-black">{s.t}</h3>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{s.d}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Reviews */}
          <section id="reviews" className="mx-auto max-w-7xl px-4 py-8">
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">What customers say {avgRating && <span className="text-amber-500">★ {avgRating}</span>}</h2>
            {reviews.length === 0 ? (
              <p className="mt-3 text-sm text-neutral-500">No reviews yet — be the first.</p>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {reviews.slice(0, 9).map((r) => (
                  <div key={r.id} className="rounded-3xl border border-neutral-200 p-5 dark:border-neutral-800">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black">{r.author}</span>
                      <span className="font-bold text-amber-500">{"★".repeat(Math.max(1, Math.min(5, r.rating)))}</span>
                    </div>
                    <p className="mt-2 text-sm text-neutral-700 dark:text-neutral-300">{r.text}</p>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-5 max-w-xl rounded-3xl border border-neutral-200 p-5 dark:border-neutral-800">
              <h3 className="font-black">Leave a review</h3>
              <input value={reviewName} onChange={(e) => setReviewName(e.target.value)} placeholder="Your name" className={`${inputCls} mt-3`} />
              <div className="mt-3 flex gap-1" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setReviewRating(n)} aria-label={`${n} stars`}
                    className={`text-2xl transition hover:scale-125 ${n <= reviewRating ? "text-amber-500" : "text-neutral-300"}`}>★</button>
                ))}
              </div>
              <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} placeholder="How was your experience?" rows={3} className={`${inputCls} mt-2`} />
              <button onClick={submitReview} className="mt-3 rounded-full bg-black px-6 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-black">Post review</button>
              {reviewMsg && <p className="mt-2 text-sm font-semibold">{reviewMsg}</p>}
            </div>
          </section>

          {/* Custom service + newsletter */}
          <section className="mx-auto grid max-w-7xl gap-4 px-4 py-8 lg:grid-cols-2">
            <div className="rounded-3xl bg-cream p-6 text-black sm:p-8 dark:bg-neutral-900 dark:text-white">
              <h2 className="text-2xl font-black tracking-tight">Request a custom service</h2>
              <p className="mt-1 text-sm opacity-70">Need something not listed? Tell Craig what you want.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <input value={reqName} onChange={(e) => setReqName(e.target.value)} placeholder="Your name" className={inputCls} />
                <input value={reqContact} onChange={(e) => setReqContact(e.target.value)} placeholder="WhatsApp number or email" className={inputCls} />
              </div>
              <textarea value={reqDetails} onChange={(e) => setReqDetails(e.target.value)} placeholder="Describe what you need…" rows={4} className={`${inputCls} mt-3`} />
              <button onClick={submitRequest} className="mt-3 rounded-full bg-black px-6 py-2.5 text-sm font-bold text-white dark:bg-lime dark:text-black">Send request</button>
              {reqMsg && <p className="mt-2 text-sm font-semibold">{reqMsg}</p>}
            </div>
            <div className="flex flex-col justify-center rounded-3xl bg-black p-6 text-white sm:p-8">
              <h2 className="text-2xl font-black tracking-tight">Join the club 🎉</h2>
              <p className="mt-1 text-sm text-neutral-300">Sign in with Gmail for Friday discounts, new editions and gaming drops — plus a welcome mail from Craig.</p>
              <div className="mt-4 flex gap-2">
                <input value={newsletterEmail} onChange={(e) => setNewsletterEmail(e.target.value)} placeholder="Your Gmail"
                  type="email" className="min-w-0 flex-1 rounded-full border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm text-white outline-none focus:border-lime" />
                <button onClick={submitNewsletter} className="shrink-0 rounded-full bg-lime px-6 py-3 text-sm font-black text-black">Join</button>
              </div>
              {newsletterMsg && <p className="mt-2 text-sm font-semibold text-lime">{newsletterMsg}</p>}
              {installPrompt && (
                <button onClick={async () => { installPrompt.prompt(); await installPrompt.userChoice.catch(() => null); setInstallPrompt(null); }}
                  className="mt-5 self-start rounded-full border border-neutral-600 px-5 py-2.5 text-sm font-bold">
                  📲 Install the D3LTASTORE app
                </button>
              )}
              <p className="mt-3 text-[11px] text-neutral-400">Android: ⋮ menu → Install app. iPhone: Share → Add to Home Screen.</p>
            </div>
          </section>
        </>
      )}

      {/* ================= SHOP ================= */}
      {view === "shop" && (
        <main className="mx-auto max-w-7xl px-4 py-8">
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
            {SECTIONS.find((s) => s.id === section)?.label}
          </h1>
          <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
            {SECTIONS.find((s) => s.id === section)?.tagline} · {visible.length} item{visible.length === 1 ? "" : "s"}
            {friday ? " · Friday discount prices live 🔥" : " · normal prices today, discounts Friday"}
          </p>

          {!sectionComingSoon && section === "clothing" && editions.length > 1 && (
            <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto" aria-label="Editions">
              {editions.map((e) => (
                <button key={e} onClick={() => setEdition(e)} className={chipCls(edition === e)}>{e}</button>
              ))}
            </div>
          )}
          {!sectionComingSoon && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="no-scrollbar flex flex-1 gap-2 overflow-x-auto" aria-label="Categories">
              {shopCategories.map((c) => (
                <button key={c} onClick={() => setCategoryFilter(c)} className={chipCls(categoryFilter === c)}>{c}</button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-neutral-500">
              Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}
                className="rounded-full border border-neutral-300 bg-white px-3 py-2 text-xs font-bold text-black dark:border-neutral-700 dark:bg-neutral-900 dark:text-white">
                <option value="featured">Featured</option>
                <option value="price-low">Price: low → high</option>
                <option value="price-high">Price: high → low</option>
                <option value="discount">Biggest discount</option>
                <option value="newest">Newest</option>
              </select>
            </label>
          </div>
          )}

          {loadingProducts ? (
            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <div key={i}><div className="skeleton aspect-[4/5] rounded-2xl" /><div className="skeleton mt-2 h-4 rounded" /></div>
              ))}
            </div>
          ) : sectionComingSoon ? (
            <div className="anim-fade-up mx-auto mt-10 max-w-2xl overflow-hidden rounded-[2rem] bg-neutral-950 px-6 py-16 text-center text-white sm:py-20">
              <p className="text-6xl">{section === "clothing" ? "👕" : "🎮"}</p>
              <p className="mt-5 text-xs font-black uppercase tracking-[0.35em] text-lime">
                {SECTIONS.find((s) => s.id === section)?.label}
              </p>
              <h2 className="mt-3 text-5xl font-black uppercase leading-none tracking-tight sm:text-6xl">
                Coming<br />Soon
              </h2>
              <p className="mx-auto mt-4 max-w-sm text-sm font-light text-neutral-300">
                {section === "clothing"
                  ? "Craig's own designs and editions are on the way — front, back and every size. Watch this space."
                  : "Gaming PCs and gear are on the way. Watch this space — the hub opens soon."}
              </p>
              <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello Deltastore! Notify me when the " + (SECTIONS.find((s) => s.id === section)?.label ?? "store") + " opens.")}`}
                target="_blank" rel="noreferrer"
                className="mt-7 inline-block rounded-full bg-white px-7 py-3 text-sm font-black text-black transition hover:bg-lime">
                Notify me on WhatsApp
              </a>
            </div>
          ) : visible.length === 0 ? (
            <div className="anim-fade-up mx-auto max-w-md py-20 text-center">
              <p className="text-6xl">{section === "clothing" ? "👕" : section === "gaming" ? "🎮" : section === "quick" ? "⚡" : "🔍"}</p>
              <h2 className="mt-4 text-xl font-black">
                {search ? "Nothing matches that search" : section === "clothing" ? "First designs dropping soon" : section === "gaming" ? "Gaming gear loading…" : "Nothing here yet"}
              </h2>
              <p className="mt-2 text-sm text-neutral-500">
                {search
                  ? "Try a different word, or browse a section above."
                  : "Craig is stocking this section — check back soon, or ask on WhatsApp what's coming."}
              </p>
              <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello Deltastore! What is coming to the " + (SECTIONS.find((s) => s.id === section)?.label ?? "store") + "?")}`}
                target="_blank" rel="noreferrer"
                className="mt-5 inline-block rounded-full bg-[#25D366] px-6 py-3 text-sm font-black text-white">
                Ask on WhatsApp
              </a>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {visible.map((p) => <ProductCard key={p.id} p={p} />)}
            </div>
          )}
        </main>
      )}

      {/* ================= LOGIN ================= */}
      {view === "login" && (
        <main className="mx-auto flex max-w-md flex-col items-center px-4 py-14">
          <div className="anim-pop w-full rounded-[2rem] border border-neutral-200 p-7 text-center shadow-sm dark:border-neutral-800">
            <div className="flex justify-center"><Logo /></div>
            <h1 className="mt-5 text-2xl font-black tracking-tight">Sign in to shop</h1>
            <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
              Type your Gmail — we&apos;ll mail you a sign-in link and code. No password to remember.
              First time? You&apos;ll also get a welcome mail from Craig 🎉
            </p>
            <input value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} type="email"
              placeholder="you@gmail.com" aria-label="Gmail address" className={`${inputCls} mt-5 text-center`}
              onKeyDown={(e) => { if (e.key === "Enter") void sendLoginLink(); }} />
            <button onClick={() => void sendLoginLink()} disabled={loginBusy}
              className="mt-3 w-full rounded-full bg-black py-3.5 text-sm font-black text-white transition active:scale-[.98] disabled:opacity-60 dark:bg-lime dark:text-black">
              {loginBusy ? "Sending…" : codeSent ? "Resend sign-in mail" : "Mail me the sign-in link"}
            </button>
            {codeSent && (
              <div className="anim-fade-up mt-5 border-t border-neutral-100 pt-5 dark:border-neutral-800">
                <p className="text-sm font-bold">Got a code in the mail? Type it here:</p>
                <input value={loginCode} onChange={(e) => setLoginCode(e.target.value)} inputMode="numeric"
                  placeholder="6-digit code" aria-label="Sign-in code" className={`${inputCls} mt-2 text-center tracking-[.3em]`}
                  onKeyDown={(e) => { if (e.key === "Enter") void verifyLoginCode(); }} />
                <button onClick={() => void verifyLoginCode()} disabled={loginBusy}
                  className="mt-3 w-full rounded-full border-2 border-black py-3 text-sm font-black transition active:scale-[.98] disabled:opacity-60 dark:border-white">
                  Verify code &amp; enter store
                </button>
              </div>
            )}
            {loginMsg && <p className="mt-4 text-sm font-semibold">{loginMsg}</p>}
            <button onClick={() => goView("home")} className="mt-5 text-sm font-bold text-neutral-500 underline underline-offset-4">
              ← Back to browsing
            </button>
          </div>
        </main>
      )}

      {/* ================= MY ORDERS ================= */}
      {view === "orders" && (
        <main className="mx-auto max-w-2xl px-4 py-8">
          <h1 className="text-3xl font-black tracking-tight">My Orders</h1>
          {userEmail && myOrders.length > 0 && (
            <>
              <p className="mt-2 text-sm text-neutral-500">Orders for {userEmail} — track your sales here.</p>
              {myOrders.map((o) => <OrderCard key={o.id} o={o} />)}
            </>
          )}
          <div className="mt-8 rounded-3xl border border-neutral-200 p-5 dark:border-neutral-800">
            <h2 className="font-black">Find an order</h2>
            <p className="mt-1 text-sm text-neutral-500">Enter your order ID or the WhatsApp number you ordered with.</p>
            <div className="mt-3 flex gap-2">
              <input value={lookupInput} onChange={(e) => setLookupInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void lookupOrder(); }}
                placeholder="Order ID (ord_…) or WhatsApp number" className={`${inputCls} min-w-0 flex-1`} />
              <button onClick={() => void lookupOrder()} className="shrink-0 rounded-full bg-black px-5 py-2.5 text-sm font-bold text-white dark:bg-lime dark:text-black">
                Find
              </button>
            </div>
            {lookupMsg && <p className="mt-3 text-sm font-semibold">{lookupMsg}</p>}
          </div>
          {lookupOrders.map((o) => <OrderCard key={o.id} o={o} />)}
          {userEmail && myOrders.length === 0 && lookupOrders.length === 0 && (
            <div className="py-14 text-center">
              <p className="text-5xl">🧾</p>
              <p className="mt-3 font-black">No orders yet</p>
              <p className="mt-1 text-sm text-neutral-500">Your orders will show here with live tracking.</p>
              <button onClick={() => goSection("quick")} className="mt-4 rounded-full bg-black px-6 py-3 text-sm font-black text-white dark:bg-lime dark:text-black">
                Shop Quick Sales
              </button>
            </div>
          )}
        </main>
      )}

      {/* ================= PROFILE ================= */}
      {view === "profile" && userEmail && (
        <main className="mx-auto max-w-2xl px-4 py-8">
          <div className="anim-fade-up text-center">
            <div className="relative mx-auto h-32 w-32">
              {profileDp ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profileDp} alt="Your display picture" width={128} height={128} className="h-32 w-32 rounded-full object-cover ring-4 ring-lime" />
              ) : (
                <span className="flex h-32 w-32 items-center justify-center rounded-full bg-neutral-100 text-5xl ring-4 ring-lime dark:bg-neutral-800">👤</span>
              )}
              <label className="absolute bottom-1 right-1 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-lime text-lg shadow transition hover:scale-110" aria-label="Change display picture">
                📷
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { onDpFile(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            <h1 className="mt-4 text-2xl font-black tracking-tight">{profileName || "D3LTASTORE member"}</h1>
            <p className="text-sm text-neutral-500">{userEmail}</p>
            <div className="mx-auto mt-6 grid max-w-md grid-cols-3 divide-x divide-neutral-200 dark:divide-neutral-800">
              {[
                { n: myOrders.length, label: "Orders" },
                { n: wishlist.length, label: "Wishlist" },
                { n: reviews.length, label: "Store reviews" },
              ].map((s) => (
                <div key={s.label}>
                  <p className="text-2xl font-black">{s.n}</p>
                  <p className="text-xs font-bold text-neutral-500">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 rounded-3xl border border-neutral-200 p-5 dark:border-neutral-800">
            <h2 className="font-black">Edit profile</h2>
            <label className="mt-3 block text-xs font-bold text-neutral-500">
              Display name
              <input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="Your name" className={`${inputCls} mt-1`} />
            </label>
            <button onClick={() => void saveProfile()} className="mt-4 rounded-full bg-black px-6 py-2.5 text-sm font-bold text-white dark:bg-lime dark:text-black">
              Save profile
            </button>
          </div>

          <nav className="mt-4 overflow-hidden rounded-3xl border border-neutral-200 dark:border-neutral-800" aria-label="Profile menu">
            {[
              { icon: "🧾", label: "My Orders — track sales", fn: () => goView("orders") },
              { icon: "❤️", label: `Wishlist (${wishlist.length})`, fn: () => goView("home") },
              { icon: "⭐", label: "Reviews", fn: () => { goView("home"); setTimeout(() => document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth" }), 350); } },
              { icon: dark ? "☀️" : "🌙", label: dark ? "Light mode" : "Dark mode", fn: toggleDark },
              { icon: "💬", label: "Help on WhatsApp", fn: () => window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello Deltastore! I need help.")}`, "_blank") },
            ].map((row) => (
              <button key={row.label} onClick={row.fn}
                className="flex w-full items-center gap-3 border-b border-neutral-100 px-5 py-4 text-left font-bold transition last:border-0 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
                <span className="text-lg">{row.icon}</span>
                <span className="flex-1">{row.label}</span>
                <span className="text-neutral-400">›</span>
              </button>
            ))}
            <button onClick={() => void signOut()}
              className="flex w-full items-center gap-3 px-5 py-4 text-left font-bold text-red-600 transition hover:bg-red-50 dark:hover:bg-red-950">
              <span className="text-lg">↩</span><span className="flex-1">Sign out</span><span>›</span>
            </button>
          </nav>

          {wishlist.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-black">Your wishlist ❤️</h2>
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3">
                {(wishlist.map((id) => productById.get(id)).filter(Boolean) as Product[]).map((p) => (
                  <ProductCard key={p.id} p={p} />
                ))}
              </div>
            </section>
          )}
        </main>
      )}

      {/* ================= FOOTER ================= */}
      <footer className="mt-6 bg-black px-4 py-14 text-white">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Logo dark />
              <p className="mt-4 text-sm leading-relaxed text-neutral-400">
                Apps &amp; tools, Craig&apos;s clothing designs and Gaming Hub. Open every day —
                discount prices every Friday. Pay on WhatsApp.
              </p>
              <p className="mt-3 text-sm font-bold text-lime">{friday ? "🔥 Friday discounts live now" : "Next Friday discounts loading…"}</p>
            </div>
            <nav aria-label="Shop">
              <h3 className="text-sm font-black uppercase tracking-widest">Shop</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-neutral-400">
                {SECTIONS.map((s) => (
                  <li key={s.id}><button onClick={() => goSection(s.id)} className="hover:text-white">{s.label}</button></li>
                ))}
              </ul>
            </nav>
            <nav aria-label="Account">
              <h3 className="text-sm font-black uppercase tracking-widest">Account</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-neutral-400">
                <li><button onClick={() => goView(userEmail ? "profile" : "login")} className="hover:text-white">{userEmail ? "Profile" : "Sign in"}</button></li>
                <li><button onClick={() => goView("orders")} className="hover:text-white">My Orders</button></li>
                <li><button onClick={() => goView("home")} className="hover:text-white">Wishlist</button></li>
                <li><button onClick={toggleDark} className="hover:text-white">{dark ? "Light mode" : "Dark mode"}</button></li>
              </ul>
            </nav>
            <nav aria-label="Help">
              <h3 className="text-sm font-black uppercase tracking-widest">Help</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-neutral-400">
                <li><a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer" className="hover:text-white">Chat on WhatsApp</a></li>
                <li><button onClick={() => goView("home")} className="hover:text-white">Request a custom service</button></li>
                <li><button onClick={() => goView("home")} className="hover:text-white">Reviews</button></li>
                <li><a href="/admin" className="hover:text-white">Admin</a></li>
              </ul>
            </nav>
          </div>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800 pt-6 text-xs text-neutral-500">
            <p>© {now.getFullYear()} D3LTASTORE · Designed by Craig</p>
            <p>Normal prices daily · Friday discount prices{friday && lagosLifeOn ? " · Lagos Life accepted on marked items" : ""}</p>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp + back to top */}
      <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello Deltastore! I have a question.")}`}
        target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"
        className="fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-2xl text-white shadow-lg transition hover:scale-110">
        💬
      </a>
      {showTop && (
        <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Back to top"
          className="anim-pop fixed bottom-24 left-4 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-black text-white shadow-lg dark:bg-lime dark:text-black">
          ↑
        </button>
      )}

      {/* Bottom navigation — app style */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95" aria-label="App navigation">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {[
            { id: "home" as View, icon: "🏠", label: "Home" },
            { id: "shop" as View, icon: "🛍️", label: "Shop" },
            { id: "cart" as const, icon: "🛒", label: "Cart" },
            { id: "orders" as View, icon: "🧾", label: "My Orders" },
            { id: "profile" as View, icon: "👤", label: "Profile" },
          ].map((t) => {
            const active = t.id === "cart" ? cartOpen : view === t.id;
            return (
              <button key={t.label}
                onClick={() => {
                  if (t.id === "cart") { if (requireLogin("see your cart")) setCartOpen(true); }
                  else goView(t.id as View);
                }}
                aria-label={t.label}
                className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold transition ${active ? "text-black dark:text-white" : "text-neutral-400"}`}>
                <span className="relative text-xl leading-none">
                  {t.id === "profile" && profileDp ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profileDp} alt="" width={24} height={24} className="h-6 w-6 rounded-full object-cover" />
                  ) : t.icon}
                  {t.id === "cart" && cartCount > 0 && (
                    <span className="absolute -right-3 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-lime px-1 text-[11px] font-black text-black">{cartCount}</span>
                  )}
                </span>
                {t.label}
                {active && <span className="h-1 w-6 rounded-full bg-lime" />}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Cart drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-label="Your cart">
          <div className="absolute inset-0 bg-black/50" onClick={() => setCartOpen(false)} />
          <div className="anim-slide-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-[2rem] bg-white shadow-xl dark:bg-neutral-950">
            <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-neutral-200 dark:bg-neutral-700" />
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3 dark:border-neutral-800">
              <h2 className="text-lg font-black">Your cart {cartCount > 0 && `(${cartCount})`}</h2>
              <button onClick={() => setCartOpen(false)} className="text-2xl font-black" aria-label="Close cart">×</button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {cartDetailed.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-5xl">🛒</p>
                  <p className="mt-3 font-black">Your cart is empty</p>
                  <p className="mt-1 text-sm text-neutral-500">Quick Sales has the deals waiting.</p>
                  <button onClick={() => { setCartOpen(false); goSection("quick"); }}
                    className="mt-4 rounded-full bg-black px-6 py-3 text-sm font-black text-white dark:bg-lime dark:text-black">
                    Shop Quick Sales
                  </button>
                </div>
              ) : (
                <>
                  {cartSavings > 0 && (
                    <div className="mb-4 rounded-2xl bg-lime/50 p-3 text-sm font-bold text-black">
                      🎉 You&apos;re saving {formatNaira(cartSavings)} with {friday ? "Friday" : "discount"} prices
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/10">
                        <div className="h-full rounded-full bg-black transition-all" style={{ width: `${Math.min(100, (cartSavings / Math.max(1, cartNormalTotal)) * 100 * 3)}%` }} />
                      </div>
                    </div>
                  )}
                  {cartDetailed.map((e, i) => (
                    <div key={`${e.id}-${e.size ?? ""}`} className="mb-3 flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={e.product!.image_url} alt={e.product!.name} width={64} height={64} loading="lazy" className="h-16 w-16 rounded-2xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{e.product!.name}</p>
                        <p className="text-xs text-neutral-500">{e.size ? `Size ${e.size} · ` : ""}{e.product!.category}</p>
                        <p className="text-sm font-black">{formatNaira((priceOf(e.product!) ?? 0) * e.qty)}</p>
                      </div>
                      <div className="flex items-center rounded-full border border-neutral-300 dark:border-neutral-700">
                        <button onClick={() => setEntryQty(i, e.qty - 1)} className="px-2.5 py-1 text-base font-black" aria-label="Decrease quantity">−</button>
                        <span className="w-6 text-center text-sm font-black">{e.qty}</span>
                        <button onClick={() => setEntryQty(i, e.qty + 1)} className="px-2.5 py-1 text-base font-black" aria-label="Increase quantity">+</button>
                      </div>
                    </div>
                  ))}
                  <div className="mt-4 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                    <div className="flex justify-between text-sm font-bold"><span>Subtotal</span><span>{formatNaira(cartTotal)}</span></div>
                    {cartSavings > 0 && (
                      <div className="mt-1 flex justify-between text-sm font-bold text-green-700 dark:text-lime">
                        <span>Discount savings</span><span>−{formatNaira(cartSavings)}</span>
                      </div>
                    )}
                    <input value={checkoutName} onChange={(e) => setCheckoutName(e.target.value)} placeholder="Your name" className={`${inputCls} mt-3`} />
                    <input value={checkoutPhone} onChange={(e) => setCheckoutPhone(e.target.value)} placeholder="Your WhatsApp number" className={`${inputCls} mt-2`} />
                    <p className="mt-4 text-sm font-bold">Payment method</p>
                    <div className="mt-2 grid gap-2">
                      <button type="button" onClick={() => setPayMethod("whatsapp")}
                        className={`rounded-2xl border px-4 py-3 text-left text-sm font-bold ${payMethod === "whatsapp" ? "border-black bg-lime/40 dark:border-lime" : "border-neutral-300 dark:border-neutral-700"}`}>
                        Pay on WhatsApp
                        <span className="block text-xs font-semibold text-neutral-500">Confirm and pay in the WhatsApp chat.</span>
                      </button>
                      {lagosOffered && (
                        <button type="button" onClick={() => setPayMethod("lagos_life")}
                          className={`rounded-2xl border px-4 py-3 text-left text-sm font-bold ${payMethod === "lagos_life" ? "border-black bg-lime/40 dark:border-lime" : "border-neutral-300 dark:border-neutral-700"}`}>
                          Pay with Lagos Life money
                          <span className="mt-1 block text-xs font-semibold text-neutral-500">
                            {cartLagos.map((e) => (
                              <span key={e.id} className="block">{e.product!.name}: {e.product!.lagos_life_price!.trim()}{e.qty > 1 ? ` × ${e.qty}` : ""}</span>
                            ))}
                          </span>
                        </button>
                      )}
                    </div>
                    {checkoutError && <p className="mt-2 text-sm font-semibold text-red-600">{checkoutError}</p>}
                    <button onClick={() => void placeOrder()} disabled={placingOrder}
                      className="mt-3 w-full rounded-full bg-black py-3.5 text-sm font-black text-white transition active:scale-[.98] disabled:opacity-60 dark:bg-lime dark:text-black">
                      {placingOrder ? "Placing order…" : `Place order · ${formatNaira(cartTotal)}`}
                    </button>
                    <p className="mt-2 text-center text-xs text-neutral-500">Signed in as {userEmail}</p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Order success */}
      {orderSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="Order placed">
          <div className="anim-pop w-full max-w-md rounded-[2rem] bg-white p-6 text-center dark:bg-neutral-950">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-lime text-3xl font-black text-black">✓</span>
            <h2 className="mt-4 text-xl font-black">Order placed!</h2>
            <p className="mt-1 text-sm text-neutral-500">Order {orderSuccess.id}</p>
            <p className="mt-1 text-lg font-black">Total: {formatNaira(orderSuccess.total_kobo)}</p>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              {orderSuccess.payMethod === "lagos_life"
                ? "You chose Lagos Life money — message Craig on WhatsApp to confirm your payment."
                : "Pay on WhatsApp to confirm your order."}
            </p>
            <a href={whatsappOrderLink(orderSuccess, orderSuccess.payMethod)} target="_blank" rel="noreferrer"
              className="mt-4 block rounded-full bg-[#25D366] py-3 text-sm font-black text-white">
              {orderSuccess.payMethod === "lagos_life" ? "Confirm on WhatsApp" : "Pay on WhatsApp"}
            </a>
            <button onClick={() => { setOrderSuccess(null); goView("orders"); }}
              className="mt-3 w-full rounded-full border border-neutral-300 py-3 text-sm font-bold dark:border-neutral-700">
              Track my order
            </button>
          </div>
        </div>
      )}

      {/* Product quick-view / detail */}
      {detail && (
        <div className="fixed inset-0 z-50" role="dialog" aria-label={detail.name}>
          <div className="absolute inset-0 bg-black/50" onClick={() => setDetail(null)} />
          <div className="anim-slide-up absolute inset-x-0 bottom-0 mx-auto max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-t-[2rem] bg-white shadow-xl dark:bg-neutral-950 sm:inset-y-8 sm:rounded-[2rem]">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-white/95 px-5 py-3 backdrop-blur dark:bg-neutral-950/95">
              <span className="rounded-full bg-lime px-3 py-1 text-[11px] font-black text-black">
                {sectionOf(detail) === "clothing" && detail.edition?.trim() ? detail.edition.trim() : detail.category}
              </span>
              <div className="flex items-center gap-2">
                <button onClick={() => void shareProduct(detail)} aria-label="Share product" className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800">↗</button>
                <button onClick={() => toggleWish(detail.id)} aria-label="Toggle wishlist"
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${wishlist.includes(detail.id) ? "bg-red-500 text-white" : "bg-neutral-100 dark:bg-neutral-800"}`}>
                  {wishlist.includes(detail.id) ? "♥" : "♡"}
                </button>
                <button onClick={() => setDetail(null)} className="text-2xl font-black" aria-label="Close product">×</button>
              </div>
            </div>
            <div className="grid gap-0 sm:grid-cols-2">
              <div className="px-5">
                <div className="relative overflow-hidden rounded-3xl bg-neutral-100 dark:bg-neutral-900">
                  <button onClick={() => setZoom((z) => !z)} className="block w-full cursor-zoom-in" aria-label="Zoom image">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imagesOf(detail)[detailImg]} alt={`${detail.name} — ${detailImg === 0 ? "front view" : detailImg === 1 ? "back view" : `view ${detailImg + 1}`}`}
                      width={800} height={1000}
                      className={`aspect-[4/5] w-full object-cover transition duration-500 ${zoom ? "scale-150" : ""}`} />
                  </button>
                  <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-bold text-white">
                    {detailImg === 0 ? "Front" : detailImg === 1 ? "Back" : `View ${detailImg + 1}`} · tap to zoom
                  </span>
                </div>
                {imagesOf(detail).length > 1 && (
                  <div className="mt-3 flex gap-2">
                    {imagesOf(detail).map((src, i) => (
                      <button key={i} onClick={() => { setDetailImg(i); setZoom(false); }}
                        aria-label={i === 0 ? "Front view" : i === 1 ? "Back view" : `View ${i + 1}`}
                        className={`overflow-hidden rounded-2xl ring-offset-2 transition ${i === detailImg ? "ring-[3px] ring-lime" : "opacity-70 hover:opacity-100"}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" width={72} height={90} className="h-[72px] w-[58px] object-cover" />
                        <span className="block bg-neutral-100 py-0.5 text-center text-[10px] font-black dark:bg-neutral-800">
                          {i === 0 ? "Front" : i === 1 ? "Back" : `View ${i + 1}`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="px-5 pb-7 pt-4 sm:pt-0">
                <h2 className="text-2xl font-black leading-tight tracking-tight">{detail.name}</h2>
                <p className="mt-1 text-sm text-neutral-500">
                  {detail.category}{avgRating && <> · <span className="font-bold text-amber-500">★ {avgRating}</span> ({reviews.length} reviews)</>}
                </p>
                <div className="mt-3"><PriceBlock p={detail} big /></div>
                {detail.stock !== null && detail.stock !== undefined && (
                  <p className={`mt-2 text-sm font-bold ${detail.stock <= 0 ? "text-red-600" : detail.stock <= 5 ? "text-orange-600" : "text-green-700 dark:text-lime"}`}>
                    {detail.stock <= 0 ? "Sold out" : detail.stock <= 5 ? `Hurry — only ${detail.stock} left` : "In stock ✓"}
                  </p>
                )}
                {Array.isArray(detail.sizes) && detail.sizes.length > 0 && (
                  <div className="mt-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-black">Select size {detailSize && <span className="text-neutral-500">· {detailSize}</span>}</p>
                      {sectionOf(detail) === "clothing" && (
                        <button onClick={() => setSizeGuide(true)} className="text-xs font-bold underline">Size guide</button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {detail.sizes.map((s) => (
                        <button key={s} onClick={() => setDetailSize(s)} aria-pressed={detailSize === s}
                          className={`min-w-12 rounded-full border-2 px-4 py-2.5 text-sm font-black transition active:scale-95 ${
                            detailSize === s
                              ? "border-black bg-black text-white dark:border-lime dark:bg-lime dark:text-black"
                              : "border-neutral-300 hover:border-black dark:border-neutral-700 dark:hover:border-white"
                          }`}>
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {detail.description && (
                  <p className="mt-5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{detail.description}</p>
                )}
                <button
                  onClick={() => { addToCart(detail, detailSize); if (userEmail && !(Array.isArray(detail.sizes) && detail.sizes.length && !detailSize)) setDetail(null); }}
                  disabled={detail.stock !== null && detail.stock !== undefined && detail.stock <= 0}
                  className="mt-6 w-full rounded-full bg-black py-4 text-sm font-black text-white transition active:scale-[.98] disabled:cursor-not-allowed disabled:bg-neutral-300 dark:bg-white dark:text-black dark:hover:bg-lime">
                  {detail.stock !== null && detail.stock !== undefined && detail.stock <= 0
                    ? "Sold out"
                    : userEmail ? "Add to Cart" : "Sign in to add to cart"}
                </button>
                {qtyInCart(detail.id) > 0 && (
                  <button onClick={() => { setDetail(null); setCartOpen(true); }}
                    className="mt-2 w-full rounded-full bg-lime py-3.5 text-sm font-black text-black">
                    View cart ({qtyInCart(detail.id)} of this item)
                  </button>
                )}
                <div className="mt-5 grid grid-cols-3 gap-2 text-center text-[11px] font-bold text-neutral-500">
                  <span className="rounded-2xl bg-neutral-50 px-2 py-3 dark:bg-neutral-900">💬 Pay on WhatsApp</span>
                  <span className="rounded-2xl bg-neutral-50 px-2 py-3 dark:bg-neutral-900">⚡ Fast delivery</span>
                  <span className="rounded-2xl bg-neutral-50 px-2 py-3 dark:bg-neutral-900">🔥 Friday discounts</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Size guide */}
      {sizeGuide && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="Size guide">
          <div className="anim-pop w-full max-w-md rounded-[2rem] bg-white p-6 dark:bg-neutral-950">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">Size guide (cm)</h2>
              <button onClick={() => setSizeGuide(false)} className="text-2xl font-black" aria-label="Close size guide">×</button>
            </div>
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left dark:border-neutral-800">
                  <th className="py-2">Size</th><th>Chest</th><th>Length</th><th>Shoulder</th>
                </tr>
              </thead>
              <tbody>
                {[["S", "96", "66", "43"], ["M", "102", "69", "45"], ["L", "108", "72", "47"], ["XL", "114", "74", "49"], ["XXL", "120", "76", "51"]].map((r) => (
                  <tr key={r[0]} className="border-b border-neutral-100 dark:border-neutral-900">
                    <td className="py-2 font-black">{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-neutral-500">Between sizes? Size up for Craig&apos;s relaxed designer fit. Still unsure — ask on WhatsApp.</p>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="anim-toast fixed bottom-24 left-1/2 z-[65] -translate-x-1/2 rounded-full bg-black px-5 py-3 text-sm font-bold text-white shadow-xl dark:bg-lime dark:text-black" role="status">
          {toast}
        </div>
      )}

      {/* Branded loading */}
      {loadingItem && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-transparent" aria-label="Loading" role="status">
          <div className="relative flex h-28 w-28 items-center justify-center">
            <span className="absolute inset-0 rounded-full border-4 border-black/10 border-t-lime dark:border-white/15 dark:border-t-lime" style={{ animation: "spinRing .8s linear infinite" }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/d3lta-mark.png" alt="" width={56} height={56} className="w-14 dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/d3lta-logo-white.png" alt="" width={56} height={56} className="hidden w-14 dark:block" />
          </div>
        </div>
      )}
    </div>
  );
}
