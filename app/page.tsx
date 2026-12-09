"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Ad, Product, Review } from "@/lib/supabase";
import { countdownParts, formatNaira, whatsappOrderLink } from "@/lib/store";

const WHATSAPP_NUMBER = "2348078074747";
const KNOWN_CATEGORIES = ["Design", "Calls", "AI Tools", "Digital Tools", "Websites"];
const GIFT_PRICE_KOBO = 2_000_000;

type Cart = Record<string, number>;

type HuntGift = {
  number: number;
  unlockMinutes: number;
  unlockAt: string | null;
  claimed: boolean;
  claimedByMe: boolean;
  claimId: string | null;
  orderId: string | null;
};

type HuntState = {
  started: boolean;
  startedAt: string | null;
  inviteCode: string | null;
  myClaimId: string | null;
  myGiftNumber: number | null;
  gifts: HuntGift[];
  closed: boolean;
};

function getVisitorId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem("bfs_visitor_id");
  if (!id) {
    id = `v_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem("bfs_visitor_id", id);
  }
  return id;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export default function Storefront() {
  const [products, setProducts] = useState<Product[]>([]);
  const [storeOpen, setStoreOpen] = useState<boolean>(false);
  const [nextOpening, setNextOpening] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [cart, setCart] = useState<Cart>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [chip, setChip] = useState<string>("All");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [slide, setSlide] = useState(0);
  const [hunt, setHunt] = useState<HuntState | null>(null);
  const [visitorId, setVisitorId] = useState("");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<{
    id: string;
    items: { name: string; qty: number; price_kobo: number }[];
    total_kobo: number;
    customer_name: string;
  } | null>(null);
  const [checkoutName, setCheckoutName] = useState("");
  const [checkoutPhone, setCheckoutPhone] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [reviewName, setReviewName] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewMsg, setReviewMsg] = useState("");
  const [reqName, setReqName] = useState("");
  const [reqContact, setReqContact] = useState("");
  const [reqDetails, setReqDetails] = useState("");
  const [reqMsg, setReqMsg] = useState("");
  const [huntMsg, setHuntMsg] = useState("");
  const huntStartedRef = useRef(false);

  // Ticking clock for countdowns.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      const r = await fetch("/api/products");
      const j = await r.json();
      if (j.products) setProducts(j.products);
    } catch {
      /* offline — products stay empty */
    }
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const r = await fetch("/api/status");
      const j = await r.json();
      setStoreOpen(!!j.open);
      setNextOpening(j.nextOpening ?? null);
    } catch {
      /* keep defaults */
    }
  }, []);

  const loadReviews = useCallback(async () => {
    try {
      const r = await fetch("/api/reviews");
      const j = await r.json();
      if (j.reviews) setReviews(j.reviews);
    } catch {
      /* ignore */
    }
  }, []);

  const loadAds = useCallback(async () => {
    try {
      const r = await fetch("/api/ads");
      const j = await r.json();
      if (j.ads) {
        setAds(j.ads);
        setSlide(0);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const loadHunt = useCallback(async (vid: string) => {
    if (!vid) return;
    try {
      const r = await fetch(`/api/hunt?visitor_id=${encodeURIComponent(vid)}`);
      const j = await r.json();
      setHunt(j);
    } catch {
      /* ignore */
    }
  }, []);

  // Initial load + invite handling.
  useEffect(() => {
    const vid = getVisitorId();
    setVisitorId(vid);
    loadProducts();
    loadStatus();
    loadReviews();
    loadAds();
    loadHunt(vid);
    // Restore cart.
    try {
      const saved = localStorage.getItem("bfs_cart");
      if (saved) setCart(JSON.parse(saved));
    } catch {
      /* ignore */
    }
    // If the visitor arrived through an invite link, unlock the hunt.
    const params = new URLSearchParams(window.location.search);
    const invite = params.get("invite");
    if (invite && !huntStartedRef.current) {
      huntStartedRef.current = true;
      fetch("/api/hunt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", visitor_id: vid, invite_code: invite }),
      })
        .then(() => loadHunt(vid))
        .catch(() => undefined);
    }
  }, [loadProducts, loadStatus, loadReviews, loadAds, loadHunt]);

  // Persist cart.
  useEffect(() => {
    try {
      localStorage.setItem("bfs_cart", JSON.stringify(cart));
    } catch {
      /* ignore */
    }
  }, [cart]);

  // Refresh status + hunt every 30s so unlock countdowns stay fresh.
  useEffect(() => {
    const t = setInterval(() => {
      loadStatus();
      if (visitorId) loadHunt(visitorId);
    }, 30000);
    return () => clearInterval(t);
  }, [visitorId, loadStatus, loadHunt]);

  // Auto-advance the ads slideshow every 5 seconds.
  useEffect(() => {
    if (ads.length <= 1) return;
    const t = setInterval(() => setSlide((s) => (s + 1) % ads.length), 5000);
    return () => clearInterval(t);
  }, [ads.length]);

  const productById = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  // Categories shown on the shop, derived from the products themselves so a
  // new category added in Admin (e.g. "General") shows up automatically.
  // The original five keep their order; anything new is appended after them.
  const CATEGORIES = useMemo(() => {
    const seen = Array.from(new Set(products.map((p) => p.category)));
    return [
      ...KNOWN_CATEGORIES.filter((c) => seen.includes(c)),
      ...seen.filter((c) => !KNOWN_CATEGORIES.includes(c)),
    ];
  }, [products]);

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (chip !== "All" && p.category !== chip) return false;
      if (q && !`${p.name} ${p.category} ${p.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, chip, search]);

  const shelves = useMemo(() => {
    const cats = chip === "All" ? CATEGORIES : [chip];
    return cats
      .map((cat) => ({ category: cat, items: visibleProducts.filter((p) => p.category === cat) }))
      .filter((s) => s.items.length > 0);
  }, [chip, visibleProducts]);

  const cartEntries = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ product: productById.get(id), qty }))
        .filter((e) => e.product && e.product.price_kobo !== null),
    [cart, productById]
  );
  const cartCount = cartEntries.reduce((s, e) => s + e.qty, 0);
  const cartTotal = cartEntries.reduce((s, e) => s + (e.product?.price_kobo ?? 0) * e.qty, 0);
  const hasGiftClaim = !!hunt?.myClaimId && !hunt.gifts.find((g) => g.claimId === hunt.myClaimId)?.orderId;

  function addToCart(id: string) {
    const p = productById.get(id);
    if (!p || p.price_kobo === null || !storeOpen) return;
    setCart((c) => ({ ...c, [id]: Math.min(99, (c[id] ?? 0) + 1) }));
  }
  function setQty(id: string, qty: number) {
    setCart((c) => {
      const next = { ...c };
      if (qty <= 0) delete next[id];
      else next[id] = Math.min(99, qty);
      return next;
    });
  }

  async function placeOrder() {
    setCheckoutError("");
    if (!storeOpen) {
      setCheckoutError("The store is closed. It opens only on Fridays in December (Dec 4, 11, 18, 25).");
      return;
    }
    if (cartEntries.length === 0 && !hasGiftClaim) {
      setCheckoutError("Your cart is empty.");
      return;
    }
    setPlacingOrder(true);
    try {
      const items = cartEntries.map((e) => ({ product_id: e.product!.id, qty: e.qty }));
      const r = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items,
          customer_name: checkoutName,
          customer_phone: checkoutPhone,
          visitor_id: visitorId,
          gift_claim_id: hasGiftClaim ? hunt!.myClaimId : null,
        }),
      });
      const j = await r.json();
      if (!r.ok) {
        setCheckoutError(j.error || "Could not place the order. Please try again.");
        return;
      }
      setOrderSuccess({
        id: j.order.id,
        items: j.order.items,
        total_kobo: j.order.total_kobo,
        customer_name: j.order.customer_name,
      });
      setCart({});
      setCartOpen(false);
      if (visitorId) loadHunt(visitorId);
    } catch {
      setCheckoutError("Could not place the order. Please try again.");
    } finally {
      setPlacingOrder(false);
    }
  }

  function inviteLink(): string {
    const code = `inv_${visitorId.replace(/^v_/, "")}`;
    const url = new URL(window.location.href);
    url.searchParams.set("invite", code);
    return url.toString();
  }

  async function copyInviteLink() {
    const link = inviteLink();
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      /* clipboard unavailable — still unlock the hunt */
    }
    setInviteCopied(true);
    setHuntMsg("Invite link copied! Share it — anyone who opens it can join the hunt.");
    // Sharing unlocks the hunt for you too.
    try {
      await fetch("/api/hunt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", visitor_id: visitorId, invite_code: `inv_${visitorId.replace(/^v_/, "")}` }),
      });
      loadHunt(visitorId);
    } catch {
      /* ignore */
    }
    setTimeout(() => setInviteCopied(false), 4000);
  }

  async function claimGift(n: number) {
    setHuntMsg("");
    try {
      const r = await fetch("/api/hunt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim", visitor_id: visitorId, gift_number: n }),
      });
      const j = await r.json();
      if (!r.ok) {
        setHuntMsg(j.error || "Could not claim the gift.");
        return;
      }
      setHuntMsg(`Gift ${n} is yours! The Video Call App (₦20,000) will be added when you check out.`);
      loadHunt(visitorId);
    } catch {
      setHuntMsg("Could not claim the gift. Please try again.");
    }
  }

  async function submitReview() {
    setReviewMsg("");
    try {
      const r = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author: reviewName || "Customer", rating: reviewRating, text: reviewText }),
      });
      const j = await r.json();
      if (!r.ok) {
        setReviewMsg(j.error || "Could not post your review.");
        return;
      }
      setReviewText("");
      setReviewName("");
      setReviewMsg("Thank you! Your review is live.");
      loadReviews();
    } catch {
      setReviewMsg("Could not post your review. Please try again.");
    }
  }

  async function submitRequest() {
    setReqMsg("");
    try {
      const r = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: reqName, contact: reqContact, details: reqDetails }),
      });
      const j = await r.json();
      if (!r.ok) {
        setReqMsg(j.error || "Could not send your request.");
        return;
      }
      setReqName("");
      setReqContact("");
      setReqDetails("");
      setReqMsg("Sent! We will get back to you on WhatsApp.");
    } catch {
      setReqMsg("Could not send your request. Please try again.");
    }
  }

  const countdown = nextOpening ? countdownParts(new Date(nextOpening), now) : null;
  const heroCountdown = storeOpen
    ? null
    : countdown;

  const categoryFirstPhoto = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of products) if (!m.has(p.category)) m.set(p.category, p.image_url);
    return m;
  }, [products]);

  return (
    <div className="min-h-screen bg-white text-ink">
      {/* Lime announcement bar */}
      <div className="bg-lime px-3 py-2 text-center text-[12px] font-bold tracking-wide text-black sm:text-[13px]">
        BLACK FRIDAY — Every Friday in December &nbsp;•&nbsp; Dec 4 &nbsp;•&nbsp; Dec 11 &nbsp;•&nbsp; Dec 18 &nbsp;•&nbsp; Dec 25
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <a href="/" className="flex items-center gap-2">
            <span className="bg-lime px-2 py-1 text-sm font-black tracking-tight text-black sm:text-base">
              Deltastore
            </span>
            <span className="hidden text-[11px] font-bold leading-tight tracking-widest text-neutral-700 sm:block">
              BLACK FRIDAY
              <br />
              STORE
            </span>
          </a>
          <nav className="ml-2 hidden items-center gap-4 text-sm font-semibold lg:flex">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => {
                  setChip(c);
                  document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="text-neutral-700 hover:text-black"
              >
                {c}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span
              className={`hidden rounded-full px-3 py-1 text-xs font-bold sm:inline-block ${
                storeOpen ? "bg-lime text-black" : "bg-neutral-100 text-neutral-600"
              }`}
            >
              {storeOpen ? "OPEN NOW" : "OPENS FRIDAY"}
            </span>
            <button
              onClick={() => setCartOpen(true)}
              className="relative rounded-full border border-neutral-300 px-4 py-2 text-sm font-bold"
              aria-label="Open cart"
            >
              Cart
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-lime text-[11px] font-black text-black">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
        {/* Centred pill search */}
        <div className="mx-auto max-w-7xl px-4 pb-3">
          <div className="mx-auto flex max-w-xl items-center overflow-hidden rounded-full border border-neutral-300 bg-white">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products…"
              className="w-full px-4 py-2.5 text-sm outline-none"
            />
            <button
              onClick={() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })}
              className="m-1 shrink-0 rounded-full bg-black px-5 py-2 text-sm font-bold text-white"
            >
              Search
            </button>
          </div>
        </div>
      </header>

      {/* Ads slideshow — only renders when at least one ad is live */}
      {ads.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-4" aria-label="Advertisements">
          <div className="relative overflow-hidden rounded-2xl">
            {ads.map((a, i) => {
              const img = (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={a.image_url}
                  alt={a.title || "Advertisement"}
                  width={1200}
                  height={675}
                  decoding="async"
                  className="aspect-[16/9] w-full object-cover sm:aspect-[16/6]"
                />
              );
              return (
                <div key={a.id} className={i === slide ? "block" : "hidden"}>
                  {a.link_url ? (
                    <a href={a.link_url} target="_blank" rel="noreferrer">
                      {img}
                    </a>
                  ) : (
                    img
                  )}
                </div>
              );
            })}
            {ads.length > 1 && (
              <>
                <button
                  onClick={() => setSlide((slide - 1 + ads.length) % ads.length)}
                  className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-lg font-black text-white"
                  aria-label="Previous ad"
                >
                  ‹
                </button>
                <button
                  onClick={() => setSlide((slide + 1) % ads.length)}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-lg font-black text-white"
                  aria-label="Next ad"
                >
                  ›
                </button>
                <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
                  {ads.map((a, i) => (
                    <button
                      key={a.id}
                      onClick={() => setSlide(i)}
                      className={`h-2 w-2 rounded-full ${i === slide ? "bg-white" : "bg-white/50"}`}
                      aria-label={`Go to ad ${i + 1}`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* Hero */}
      <section className="bg-black px-4 py-12 text-white sm:py-16">
        <div className="mx-auto max-w-7xl text-center">
          <span className="inline-block rounded-full bg-lime px-3 py-1 text-xs font-black tracking-widest text-black">
            BLACK FRIDAY
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            FRIDAY PRICES.
            <br />
            ZERO FULL PRICE.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm text-neutral-300 sm:text-base">
            Services and tools at Black Friday prices — but only on Fridays in December.
            When Friday ends, the prices go back up.
          </p>
          {storeOpen ? (
            <div className="mt-6">
              <span className="inline-block rounded-full bg-lime px-4 py-2 text-sm font-black text-black">
                OPEN NOW — Shop the drop
              </span>
            </div>
          ) : (
            heroCountdown && (
              <div className="mt-6 flex items-center justify-center gap-2">
                {[
                  { label: "Days", value: heroCountdown.days },
                  { label: "Hours", value: heroCountdown.hours },
                  { label: "Mins", value: heroCountdown.minutes },
                  { label: "Secs", value: heroCountdown.seconds },
                ].map((b) => (
                  <div key={b.label} className="w-[70px] rounded-xl border border-neutral-700 bg-neutral-900 px-2 py-3">
                    <div className="text-2xl font-black text-lime">{pad(b.value)}</div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">{b.label}</div>
                  </div>
                ))}
              </div>
            )
          )}
          <div className="mt-6">
            <a
              href="#shop"
              className="inline-block rounded-full bg-lime px-7 py-3 text-sm font-black text-black"
            >
              Shop the drop
            </a>
          </div>
          <p className="mt-4 text-xs font-semibold text-neutral-400">
            Next opening: Friday Dec 4 &nbsp;•&nbsp; Dec 11 &nbsp;•&nbsp; Dec 18 &nbsp;•&nbsp; Dec 25
          </p>
        </div>
      </section>

      {/* Trust pills */}
      <section className="mx-auto max-w-7xl px-4 py-5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {["Fast delivery", "Secure payment", "Pay on WhatsApp", "WhatsApp help"].map((t) => (
            <span key={t} className="rounded-full bg-cream px-4 py-2 text-xs font-bold text-neutral-800">
              {t}
            </span>
          ))}
        </div>
      </section>

      {/* Trending chips */}
      <section className="mx-auto max-w-7xl px-4">
        <div className="no-scrollbar flex gap-2 overflow-x-auto bg-black p-2 rounded-full">
          {["All", "Trending now", ...CATEGORIES].map((c) => {
            const active = chip === c || (c === "Trending now" && chip === "All");
            return (
              <button
                key={c}
                onClick={() => setChip(c === "Trending now" ? "All" : c)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold sm:text-sm ${
                  active ? "bg-lime text-black" : "bg-neutral-800 text-white"
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>
      </section>

      {/* Shop by category circles */}
      <section className="mx-auto max-w-7xl px-4 pt-8">
        <h2 className="text-xl font-black sm:text-2xl">Shop by category</h2>
        <div className="mt-4 flex gap-5 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((c) => {
            const photo = categoryFirstPhoto.get(c);
            const count = products.filter((p) => p.category === c).length;
            return (
              <button
                key={c}
                onClick={() => {
                  setChip(c);
                  document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="shrink-0 text-center"
              >
                <span className="block h-20 w-20 overflow-hidden rounded-full ring-4 ring-lime sm:h-24 sm:w-24">
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt={c} width={96} height={96} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-neutral-100 text-xs font-bold">
                      {c}
                    </span>
                  )}
                </span>
                <span className="mt-2 block text-xs font-bold">{c}</span>
                <span className="block text-[11px] text-neutral-500">{count} item{count === 1 ? "" : "s"}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Product shelves */}
      <main id="shop" className="mx-auto max-w-7xl px-4 pb-4 pt-6">
        {shelves.length === 0 && (
          <p className="py-10 text-center text-sm text-neutral-500">
            No products match your search.
          </p>
        )}
        {shelves.map((shelf) => (
          <section key={shelf.category} className="mb-10">
            <div className="mb-3 flex items-end justify-between">
              <div>
                <h2 className="text-xl font-black sm:text-2xl">{shelf.category}</h2>
                <p className="text-xs text-neutral-500">
                  {shelf.items.length} item{shelf.items.length === 1 ? "" : "s"}
                </p>
              </div>
              <button
                onClick={() => setChip(shelf.category)}
                className="text-sm font-bold underline"
              >
                View all →
              </button>
            </div>
            <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2">
              {shelf.items.map((p) => {
                const hasPrice = p.price_kobo !== null;
                const qty = cart[p.id] ?? 0;
                const discount =
                  p.price_kobo !== null &&
                  p.normal_price_kobo !== null &&
                  p.normal_price_kobo > p.price_kobo
                    ? Math.round((1 - p.price_kobo / p.normal_price_kobo) * 100)
                    : null;
                return (
                  <article key={p.id} className="w-[220px] shrink-0 sm:w-[240px]">
                    <div className="relative overflow-hidden rounded-2xl bg-neutral-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.image_url}
                        alt={p.name}
                        width={480}
                        height={600}
                        className="aspect-[4/5] w-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                      {discount !== null && (
                        <span className="absolute left-2 top-2 rounded-full bg-lime px-2 py-1 text-[11px] font-black text-black">
                          −{discount}%
                        </span>
                      )}
                      {!storeOpen && (
                        <span className="absolute right-2 top-2 rounded-full bg-black px-2 py-1 text-[11px] font-bold text-white">
                          Opens Friday
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-sm font-bold leading-snug">{p.name}</h3>
                    <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{p.description}</p>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      {hasPrice ? (
                        <>
                          <span className="text-base font-black">{formatNaira(p.price_kobo!)}</span>
                          {p.normal_price_kobo && p.normal_price_kobo > p.price_kobo! && (
                            <span className="text-xs text-neutral-400 line-through">
                              {formatNaira(p.normal_price_kobo)}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-sm font-bold text-neutral-500">Price drops Friday</span>
                      )}
                    </div>
                    {hasPrice && (
                      <div className="mt-2">
                        {qty === 0 ? (
                          <button
                            onClick={() => addToCart(p.id)}
                            disabled={!storeOpen}
                            className={`w-full rounded-full py-2 text-sm font-bold ${
                              storeOpen ? "bg-black text-white" : "cursor-not-allowed bg-neutral-200 text-neutral-500"
                            }`}
                          >
                            {storeOpen ? "Add to cart" : "Opens Friday"}
                          </button>
                        ) : (
                          <div className="flex items-center justify-between rounded-full border border-neutral-300 px-2 py-1">
                            <button onClick={() => setQty(p.id, qty - 1)} className="px-3 py-1 text-lg font-black" aria-label="Decrease quantity">−</button>
                            <span className="text-sm font-black">{qty}</span>
                            <button onClick={() => setQty(p.id, qty + 1)} className="px-3 py-1 text-lg font-black" aria-label="Increase quantity">+</button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </main>

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-8">
        <h2 className="text-xl font-black sm:text-2xl">How it works</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            { n: "1", t: "Pick a service", d: "Choose what you need from the store and add it to your cart." },
            { n: "2", t: "Pay on WhatsApp", d: "Place your order and confirm payment with us on WhatsApp." },
            { n: "3", t: "Receive it", d: "We deliver your service or tool straight to you." },
          ].map((s) => (
            <div key={s.n} className="rounded-2xl border border-neutral-200 p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-lime text-base font-black text-black">
                {s.n}
              </span>
              <h3 className="mt-3 text-base font-black">{s.t}</h3>
              <p className="mt-1 text-sm text-neutral-600">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Treasure hunt */}
      <section id="treasure-hunt" className="mx-auto max-w-7xl px-4 py-8">
        <div className="overflow-hidden rounded-3xl bg-black text-white">
          <div className="p-6 sm:p-8">
            <span className="inline-block rounded-full bg-lime px-3 py-1 text-xs font-black text-black">
              TREASURE HUNT
            </span>
            <h2 className="mt-3 text-2xl font-black sm:text-3xl">
              Hunt the hidden Video Call App — ₦20,000
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-neutral-300">
              One service is hidden at a very cheap price. Invite friends to unlock the hunt,
              stay on the page, and claim one of only 3 gifts. One per person, first come first served.
              The gifts unlock after 5, 10 and 20 minutes.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                onClick={copyInviteLink}
                className="rounded-full bg-lime px-6 py-3 text-sm font-black text-black"
              >
                {inviteCopied ? "Link copied!" : "Invite Friends — unlock the hunt"}
              </button>
              {hunt?.started && (
                <span className="rounded-full bg-neutral-800 px-4 py-2 text-xs font-bold text-lime">
                  Hunt unlocked
                </span>
              )}
            </div>
            {huntMsg && <p className="mt-3 text-sm font-semibold text-lime">{huntMsg}</p>}
            {hunt && (
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                {hunt.gifts.map((g) => {
                  const unlockAt = g.unlockAt ? new Date(g.unlockAt) : null;
                  const cd = unlockAt ? countdownParts(unlockAt, now) : null;
                  const unlocked = unlockAt ? now >= unlockAt : false;
                  const canClaim = hunt.started && unlocked && !g.claimed && !hunt.myClaimId;
                  return (
                    <div key={g.number} className="rounded-2xl border border-neutral-700 bg-neutral-900 p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-black">Gift {g.number}</span>
                        <span className="rounded-full bg-lime px-2 py-0.5 text-[11px] font-black text-black">
                          ₦20,000
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-400">Video Call App</p>
                      {g.claimed ? (
                        <p className="mt-3 text-sm font-bold text-neutral-300">
                          {g.claimedByMe ? "Claimed by you — add it at checkout." : "Claimed by someone else."}
                        </p>
                      ) : !hunt.started ? (
                        <p className="mt-3 text-sm text-neutral-400">
                          Invite friends to unlock. Unlocks {g.unlockMinutes} min after you join.
                        </p>
                      ) : !unlocked && cd ? (
                        <p className="mt-3 text-sm font-bold text-lime">
                          Unlocks in {cd.minutes}:{pad(cd.seconds)}
                        </p>
                      ) : (
                        <button
                          onClick={() => claimGift(g.number)}
                          disabled={!canClaim}
                          className="mt-3 w-full rounded-full bg-lime py-2 text-sm font-black text-black disabled:cursor-not-allowed disabled:bg-neutral-700 disabled:text-neutral-400"
                        >
                          {hunt.myClaimId ? "You already have a gift" : "Claim gift"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {hunt?.closed && <p className="mt-4 text-sm font-bold text-neutral-300">All 3 gifts have been claimed — the hunt is closed.</p>}
          </div>
        </div>
      </section>

      {/* Reviews */}
      <section id="reviews" className="mx-auto max-w-7xl px-4 py-8">
        <h2 className="text-xl font-black sm:text-2xl">What customers say</h2>
        {reviews.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-500">No reviews yet — be the first to share yours.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-2xl border border-neutral-200 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black">{r.author}</span>
                  <span className="text-sm font-bold text-lime">{"★".repeat(Math.max(1, Math.min(5, r.rating)))}</span>
                </div>
                <p className="mt-2 text-sm text-neutral-700">{r.text}</p>
              </div>
            ))}
          </div>
        )}
        <div className="mt-5 max-w-xl rounded-2xl border border-neutral-200 p-4">
          <h3 className="text-sm font-black">Leave a review</h3>
          <input
            value={reviewName}
            onChange={(e) => setReviewName(e.target.value)}
            placeholder="Your name"
            className="mt-3 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm outline-none"
          />
          <div className="mt-2 flex items-center gap-2">
            <label className="text-sm font-semibold">Rating</label>
            <select
              value={reviewRating}
              onChange={(e) => setReviewRating(Number(e.target.value))}
              className="rounded-xl border border-neutral-300 px-2 py-1.5 text-sm"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n} star{n === 1 ? "" : "s"}</option>
              ))}
            </select>
          </div>
          <textarea
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            placeholder="How was your experience?"
            rows={3}
            className="mt-2 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm outline-none"
          />
          <button onClick={submitReview} className="mt-2 rounded-full bg-black px-5 py-2 text-sm font-bold text-white">
            Post review
          </button>
          {reviewMsg && <p className="mt-2 text-sm font-semibold">{reviewMsg}</p>}
        </div>
      </section>

      {/* Request a custom service */}
      <section id="request" className="mx-auto max-w-7xl px-4 py-8">
        <div className="rounded-3xl bg-cream p-6 sm:p-8">
          <h2 className="text-xl font-black sm:text-2xl">Request a custom service</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Need something that is not listed? Tell us what you want and we will get back to you.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <input
              value={reqName}
              onChange={(e) => setReqName(e.target.value)}
              placeholder="Your name"
              className="rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm outline-none"
            />
            <input
              value={reqContact}
              onChange={(e) => setReqContact(e.target.value)}
              placeholder="WhatsApp number or email"
              className="rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm outline-none"
            />
          </div>
          <textarea
            value={reqDetails}
            onChange={(e) => setReqDetails(e.target.value)}
            placeholder="Describe the service you need…"
            rows={4}
            className="mt-3 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm outline-none"
          />
          <button onClick={submitRequest} className="mt-3 rounded-full bg-black px-6 py-2.5 text-sm font-bold text-white">
            Send request
          </button>
          {reqMsg && <p className="mt-2 text-sm font-semibold">{reqMsg}</p>}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-black px-4 py-10 text-white">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="bg-lime px-2 py-1 text-sm font-black text-black">Deltastore</span>
              <span className="ml-2 text-xs font-bold tracking-widest text-neutral-400">BLACK FRIDAY STORE</span>
            </div>
            <p className="text-xs text-neutral-400">
              Open only on Fridays in December 2026 — Dec 4, 11, 18, 25.
            </p>
          </div>
          <nav className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-bold text-neutral-400" aria-label="Store sections">
            <a href="#shop" className="hover:text-white">Shop</a>
            <a href="#how-it-works" className="hover:text-white">How it works</a>
            <a href="#treasure-hunt" className="hover:text-white">Treasure Hunt</a>
            <a href="#reviews" className="hover:text-white">Reviews</a>
            <a href="#request" className="hover:text-white">Request a custom service</a>
          </nav>
          <p className="mt-6 text-xs text-neutral-500">
            Pay on WhatsApp after placing your order. Questions? Chat with us on WhatsApp.
          </p>
        </div>
      </footer>

      {/* Floating WhatsApp button */}
      <a
        href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello Deltastore! I have a question about the Black Friday Store.")}`}
        target="_blank"
        rel="noreferrer"
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg"
        aria-label="Chat on WhatsApp"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7">
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Zm0 2a8 8 0 1 1-4.1 14.9l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 0 1 12 4Zm-3.6 4.6c-.2 0-.5.1-.7.4-.2.3-.9.9-.9 2.1s.9 2.4 1.1 2.6c.1.2 1.9 2.9 4.6 4 .6.3 1.1.4 1.5.6.6.2 1.2.2 1.6.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.3-.2-.7-.4l-1.9-.9c-.3-.2-.6-.1-.9.3l-.5.6c-.2.2-.3.2-.6.1-.3-.2-1.2-.4-2.2-1.4-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6l.5-.6c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.1c-.2-.5-.4-.5-.7-.5Z" />
        </svg>
      </a>

      {/* Cart drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setCartOpen(false)} />
          <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
              <h2 className="text-lg font-black">Your cart</h2>
              <button onClick={() => setCartOpen(false)} className="text-2xl font-black" aria-label="Close cart">×</button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {cartEntries.length === 0 && !hasGiftClaim && (
                <p className="py-8 text-center text-sm text-neutral-500">Your cart is empty.</p>
              )}
              {cartEntries.map((e) => (
                <div key={e.product!.id} className="mb-3 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={e.product!.image_url} alt={e.product!.name} width={64} height={64} loading="lazy" decoding="async" className="h-16 w-16 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{e.product!.name}</p>
                    <p className="text-sm font-black">{formatNaira(e.product!.price_kobo!)}</p>
                  </div>
                  <div className="flex items-center rounded-full border border-neutral-300">
                    <button onClick={() => setQty(e.product!.id, e.qty - 1)} className="px-2.5 py-1 text-base font-black" aria-label="Decrease quantity">−</button>
                    <span className="w-6 text-center text-sm font-black">{e.qty}</span>
                    <button onClick={() => setQty(e.product!.id, e.qty + 1)} className="px-2.5 py-1 text-base font-black" aria-label="Increase quantity">+</button>
                  </div>
                </div>
              ))}
              {hasGiftClaim && (
                <div className="mb-3 flex items-center gap-3 rounded-2xl bg-lime/40 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/video-call.jpg" alt="Video Call App" width={64} height={64} loading="lazy" decoding="async" className="h-16 w-16 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">Video Call App (Treasure Hunt Gift)</p>
                    <p className="text-sm font-black">{formatNaira(GIFT_PRICE_KOBO)}</p>
                  </div>
                  <span className="rounded-full bg-lime px-2 py-1 text-[11px] font-black text-black">GIFT</span>
                </div>
              )}
              <div className="mt-4 border-t border-neutral-200 pt-4">
                <div className="flex justify-between text-sm font-bold">
                  <span>Total</span>
                  <span>{formatNaira(cartTotal + (hasGiftClaim ? GIFT_PRICE_KOBO : 0))}</span>
                </div>
                <input
                  value={checkoutName}
                  onChange={(e) => setCheckoutName(e.target.value)}
                  placeholder="Your name"
                  className="mt-3 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm outline-none"
                />
                <input
                  value={checkoutPhone}
                  onChange={(e) => setCheckoutPhone(e.target.value)}
                  placeholder="Your WhatsApp number"
                  className="mt-2 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm outline-none"
                />
                {checkoutError && <p className="mt-2 text-sm font-semibold text-red-600">{checkoutError}</p>}
                <button
                  onClick={placeOrder}
                  disabled={placingOrder || (!storeOpen && cartEntries.length === 0 && !hasGiftClaim)}
                  className={`mt-3 w-full rounded-full py-3 text-sm font-black ${
                    storeOpen ? "bg-black text-white" : "cursor-not-allowed bg-neutral-200 text-neutral-500"
                  }`}
                >
                  {placingOrder ? "Placing order…" : storeOpen ? "Place order" : "Store opens Friday"}
                </button>
                {!storeOpen && (
                  <p className="mt-2 text-center text-xs text-neutral-500">
                    Ordering opens on Friday in December (Dec 4, 11, 18, 25).
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Order success */}
      {orderSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-lime text-3xl font-black text-black">✓</span>
            <h2 className="mt-4 text-xl font-black">Order placed!</h2>
            <p className="mt-1 text-sm text-neutral-600">Order {orderSuccess.id}</p>
            <p className="mt-1 text-lg font-black">Total: {formatNaira(orderSuccess.total_kobo)}</p>
            <p className="mt-2 text-sm text-neutral-600">
              Pay on WhatsApp to confirm your order.
            </p>
            <a
              href={whatsappOrderLink(orderSuccess)}
              target="_blank"
              rel="noreferrer"
              className="mt-4 block rounded-full bg-[#25D366] py-3 text-sm font-black text-white"
            >
              Pay on WhatsApp
            </a>
            <button
              onClick={() => setOrderSuccess(null)}
              className="mt-3 w-full rounded-full border border-neutral-300 py-3 text-sm font-bold"
            >
              Continue shopping
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
