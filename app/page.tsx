"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Ad, Product, Review } from "@/lib/supabase";
import { countdownParts, formatNaira, whatsappOrderLink } from "@/lib/store";

const WHATSAPP_NUMBER = "2348078074747";
const KNOWN_CATEGORIES = ["Design", "Calls", "AI Tools", "Digital Tools", "Websites"];

type Cart = Record<string, number>;
type Tab = "home" | "shop" | "orders";
type PayMethod = "whatsapp" | "lagos_life";

type LookupOrder = {
  id: string;
  items: { name: string; qty: number; price_kobo: number }[];
  total_kobo: number;
  customer_name: string;
  status: string;
  created_at: string;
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

// One product card, used by the Home shelves and the Shop grid alike.
function ProductCard({
  p,
  qty,
  storeOpen,
  className,
  onAdd,
  onSetQty,
  onOpen,
}: {
  p: Product;
  qty: number;
  storeOpen: boolean;
  className: string;
  onAdd: (id: string) => void;
  onSetQty: (id: string, qty: number) => void;
  onOpen: (id: string) => void;
}) {
  const hasPrice = p.price_kobo !== null;
  const discount =
    p.price_kobo !== null &&
    p.normal_price_kobo !== null &&
    p.normal_price_kobo > p.price_kobo
      ? Math.round((1 - p.price_kobo / p.normal_price_kobo) * 100)
      : null;
  return (
    <article className={className}>
      <button
        onClick={() => onOpen(p.id)}
        className="relative block w-full overflow-hidden rounded-2xl bg-neutral-100 text-left"
        aria-label={`View ${p.name}`}
      >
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
      </button>
      <button onClick={() => onOpen(p.id)} className="mt-2 block text-left">
        <h3 className="text-xs font-bold leading-snug">{p.name}</h3>
      </button>
      <p className="mt-0.5 line-clamp-1 text-[11px] text-neutral-500">{p.description}</p>
      <div className="mt-1 flex items-baseline gap-1.5">
        {hasPrice ? (
          <>
            <span className="text-sm font-black">{formatNaira(p.price_kobo!)}</span>
            {p.normal_price_kobo && p.normal_price_kobo > p.price_kobo! && (
              <span className="text-[11px] text-neutral-400 line-through">
                {formatNaira(p.normal_price_kobo)}
              </span>
            )}
          </>
        ) : (
          <span className="text-xs font-bold text-neutral-500">Price drops Friday</span>
        )}
      </div>
      {(p.lagos_life_price ?? "").trim() && (
        <p className="mt-1 inline-block rounded-full bg-lime/60 px-2 py-0.5 text-[11px] font-bold text-black">
          Lagos Life: {p.lagos_life_price!.trim()}
        </p>
      )}
      {hasPrice && (
        <div className="mt-1.5">
          {qty === 0 ? (
            <button
              onClick={() => onAdd(p.id)}
              disabled={!storeOpen}
              className={`w-full rounded-full py-1.5 text-xs font-bold ${
                storeOpen ? "bg-black text-white" : "cursor-not-allowed bg-neutral-200 text-neutral-500"
              }`}
            >
              {storeOpen ? "Add to cart" : "Opens Friday"}
            </button>
          ) : (
            <div className="flex items-center justify-between rounded-full border border-neutral-300 px-1.5 py-0.5">
              <button onClick={() => onSetQty(p.id, qty - 1)} className="px-2 py-0.5 text-base font-black" aria-label="Decrease quantity">−</button>
              <span className="text-xs font-black">{qty}</span>
              <button onClick={() => onSetQty(p.id, qty + 1)} className="px-2 py-0.5 text-base font-black" aria-label="Increase quantity">+</button>
            </div>
          )}
        </div>
      )}
    </article>
  );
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
  const [visitorId, setVisitorId] = useState("");
  const [orderSuccess, setOrderSuccess] = useState<{
    id: string;
    items: { name: string; qty: number; price_kobo: number; lagos_life_price?: string | null }[];
    total_kobo: number;
    customer_name: string;
    payMethod: PayMethod;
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

  // App interface state.
  const [tab, setTab] = useState<Tab>("home");
  // "Pay with Lagos Life money" — Craig turns it on in Admin (Store settings).
  // The price itself is set per product in the admin Products tab.
  const [lagosLife, setLagosLife] = useState<{ enabled: boolean } | null>(null);
  const [payMethod, setPayMethod] = useState<PayMethod>("whatsapp");
  // Branded loading screen shown briefly when a product is tapped.
  const [loadingItem, setLoadingItem] = useState(false);
  // Product detail view (opened by tapping a product).
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  // PWA install prompt (Android/Chrome), when the browser offers it.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  // My Orders lookup.
  const [lookupInput, setLookupInput] = useState("");
  const [lookupMsg, setLookupMsg] = useState("");
  const [lookupOrders, setLookupOrders] = useState<LookupOrder[]>([]);
  const [lookupBusy, setLookupBusy] = useState(false);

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

  // Store settings — currently only used for the Lagos Life payment toggle.
  const loadSettings = useCallback(async () => {
    try {
      const r = await fetch("/api/settings");
      const j = await r.json();
      const ll = j.settings?.lagos_life as { enabled?: boolean } | undefined;
      setLagosLife({ enabled: !!ll?.enabled });
    } catch {
      /* ignore — payment stays WhatsApp-only */
    }
  }, []);

  // Initial load.
  useEffect(() => {
    const vid = getVisitorId();
    setVisitorId(vid);
    loadProducts();
    loadStatus();
    loadReviews();
    loadAds();
    loadSettings();
    // Restore cart.
    try {
      const saved = localStorage.getItem("bfs_cart");
      if (saved) setCart(JSON.parse(saved));
    } catch {
      /* ignore */
    }
  }, [loadProducts, loadStatus, loadReviews, loadAds, loadSettings]);

  // Persist cart.
  useEffect(() => {
    try {
      localStorage.setItem("bfs_cart", JSON.stringify(cart));
    } catch {
      /* ignore */
    }
  }, [cart]);

  // Refresh status every 30s so the open/closed state stays fresh.
  useEffect(() => {
    const t = setInterval(() => {
      loadStatus();
    }, 30000);
    return () => clearInterval(t);
  }, [loadStatus]);

  // Auto-advance the ads slideshow every 5 seconds.
  useEffect(() => {
    if (ads.length <= 1) return;
    const t = setInterval(() => setSlide((s) => (s + 1) % ads.length), 5000);
    return () => clearInterval(t);
  }, [ads.length]);

  // Capture the PWA install prompt when the browser offers it.
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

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

  // Lagos Life is offered only when Craig turned it on AND at least one
  // item in the cart has a Lagos Life price set on that product.
  const cartLagosItems = cartEntries.filter(
    (e) => (e.product?.lagos_life_price ?? "").trim().length > 0
  );
  const lagosLifeOn = !!lagosLife?.enabled && cartLagosItems.length > 0;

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

  // Tapping a product shows the branded loading screen briefly, then the
  // item is added to the cart as normal.
  function addToCartWithLoading(id: string) {
    const p = productById.get(id);
    if (!p || p.price_kobo === null || !storeOpen) return;
    setLoadingItem(true);
    window.setTimeout(() => {
      addToCart(id);
      setLoadingItem(false);
    }, 700);
  }

  // Tapping a product (image or name) shows the loading screen briefly,
  // then opens the full product detail.
  function openDetail(id: string) {
    const p = productById.get(id);
    if (!p) return;
    setLoadingItem(true);
    window.setTimeout(() => {
      setDetailProduct(p);
      setLoadingItem(false);
    }, 700);
  }

  // Add to Cart from the product detail: add the item, then close the detail.
  function addFromDetail(id: string) {
    addToCart(id);
    setDetailProduct(null);
  }

  async function placeOrder() {
    setCheckoutError("");
    if (!storeOpen) {
      setCheckoutError("The store is closed. It opens only on Fridays in December (Dec 4, 11, 18, 25).");
      return;
    }
    if (cartEntries.length === 0) {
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
        payMethod,
      });
      setCart({});
      setCartOpen(false);
    } catch {
      setCheckoutError("Could not place the order. Please try again.");
    } finally {
      setPlacingOrder(false);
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

  // My Orders — look up by order ID or by the WhatsApp number used to order.
  async function lookupOrder() {
    const q = lookupInput.trim();
    setLookupMsg("");
    setLookupOrders([]);
    if (!q) {
      setLookupMsg("Enter your order ID or the WhatsApp number you ordered with.");
      return;
    }
    setLookupBusy(true);
    try {
      const digits = q.replace(/\D/g, "");
      const isPhone = digits.length >= 10 && !q.startsWith("ord_");
      const url = isPhone
        ? `/api/orders/lookup?phone=${encodeURIComponent(q)}`
        : `/api/orders/lookup?order_id=${encodeURIComponent(q)}`;
      const r = await fetch(url);
      const j = await r.json();
      if (!r.ok) {
        setLookupMsg(j.error || "Could not look up your order.");
        return;
      }
      if (!j.orders || j.orders.length === 0) {
        setLookupMsg("No order found for that. Check the order ID or number and try again.");
        return;
      }
      setLookupOrders(j.orders);
    } catch {
      setLookupMsg("Could not look up your order. Please try again.");
    } finally {
      setLookupBusy(false);
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    try {
      installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      /* ignore */
    }
    setInstallPrompt(null);
  }

  const countdown = nextOpening ? countdownParts(new Date(nextOpening), now) : null;
  const heroCountdown = storeOpen ? null : countdown;

  const categoryFirstPhoto = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of products) if (!m.has(p.category)) m.set(p.category, p.image_url);
    return m;
  }, [products]);

  // Category chips row, shared by the Home and Shop tabs.
  const chipsRow = (
    <div className="no-scrollbar flex gap-2 overflow-x-auto rounded-full bg-black p-2">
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
  );

  return (
    <div className="min-h-screen bg-white pb-24 text-ink">
      {/* Lime announcement bar */}
      <div className="bg-lime px-3 py-2 text-center text-[12px] font-bold tracking-wide text-black sm:text-[13px]">
        BLACK FRIDAY — Every Friday in December &nbsp;•&nbsp; Dec 4 &nbsp;•&nbsp; Dec 11 &nbsp;•&nbsp; Dec 18 &nbsp;•&nbsp; Dec 25
      </div>

      {/* App-style header: logo, status, search */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3">
          <button
            onClick={() => setTab("home")}
            className="flex shrink-0 items-center gap-2"
            aria-label="Deltastore home"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/d3lta-mark.png"
              alt="D3LTA STORE logo"
              width={48}
              height={44}
              className="h-10 w-auto"
            />
            <span className="text-sm font-black tracking-tight text-black sm:text-base">
              D3LTA STORE
            </span>
          </button>
          <span
            className={`hidden shrink-0 rounded-full px-3 py-1 text-xs font-bold sm:inline-block ${
              storeOpen ? "bg-lime text-black" : "bg-neutral-100 text-neutral-600"
            }`}
          >
            {storeOpen ? "OPEN NOW" : "OPENS FRIDAY"}
          </span>
          {installPrompt && (
            <button
              onClick={installApp}
              className="shrink-0 rounded-full bg-black px-3 py-1.5 text-xs font-bold text-white"
            >
              Install app
            </button>
          )}
          <div className="ml-auto flex min-w-0 flex-1 items-center overflow-hidden rounded-full border border-neutral-300 bg-neutral-50 sm:max-w-md">
            <span className="pl-3 text-sm text-neutral-400" aria-hidden>
              ⌕
            </span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products…"
              className="w-full bg-transparent px-2 py-2 text-sm outline-none"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="shrink-0 px-2 text-sm font-bold text-neutral-500"
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ============ HOME TAB ============ */}
      {tab === "home" && (
        <>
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
                <button
                  onClick={() => setTab("shop")}
                  className="inline-block rounded-full bg-lime px-7 py-3 text-sm font-black text-black"
                >
                  Shop the drop
                </button>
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
          <section className="mx-auto max-w-7xl px-4">{chipsRow}</section>

          {/* Shop by category circles */}
          <section className="mx-auto max-w-7xl px-4 pt-8">
            <h2 className="text-xl font-black sm:text-2xl">Shop by category</h2>
            <div className="no-scrollbar mt-4 flex gap-5 overflow-x-auto pb-1">
              {CATEGORIES.map((c) => {
                const photo = categoryFirstPhoto.get(c);
                const count = products.filter((p) => p.category === c).length;
                return (
                  <button
                    key={c}
                    onClick={() => {
                      setChip(c);
                      setTab("shop");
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
          <main className="mx-auto max-w-7xl px-4 pb-4 pt-6">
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
                    onClick={() => {
                      setChip(shelf.category);
                      setTab("shop");
                    }}
                    className="text-sm font-bold underline"
                  >
                    View all →
                  </button>
                </div>
                <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
                  {shelf.items.map((p) => (
                    <ProductCard
                      key={p.id}
                      p={p}
                      qty={cart[p.id] ?? 0}
                      storeOpen={storeOpen}
                      className="w-[140px] shrink-0 sm:w-[150px]"
                      onAdd={addToCartWithLoading}
                      onSetQty={setQty}
                      onOpen={openDetail}
                    />
                  ))}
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

          {/* Get the app (PWA) */}
          <section className="mx-auto max-w-7xl px-4 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-black p-5 text-white sm:p-6">
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/d3lta-logo-white.png"
                  alt="D3LTA STORE logo"
                  width={88}
                  height={100}
                  className="h-20 w-auto shrink-0"
                />
                <div>
                  <h2 className="text-base font-black sm:text-lg">Get the Deltastore app</h2>
                  <p className="mt-1 text-xs text-neutral-300 sm:text-sm">
                    Install it on your phone for faster shopping — no app store needed.
                  </p>
                  <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">
                    Android: tap the ⋮ menu, then “Install app” (or “Add to Home screen”).
                    iPhone: tap Share, then “Add to Home Screen”.
                  </p>
                </div>
              </div>
              {installPrompt && (
                <button
                  onClick={installApp}
                  className="shrink-0 rounded-full bg-lime px-6 py-3 text-sm font-black text-black"
                >
                  Install app
                </button>
              )}
            </div>
          </section>

          {/* Footer */}
          <footer className="bg-black px-4 py-10 text-white">
            <div className="mx-auto max-w-7xl">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-lime">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/d3lta-mark.png" alt="D3LTA STORE logo" width={28} height={26} className="h-6 w-auto" />
                  </span>
                  <span className="text-sm font-black tracking-tight text-white">D3LTA STORE</span>
                  <span className="ml-1 text-xs font-bold tracking-widest text-neutral-400">BLACK FRIDAY STORE</span>
                </div>
                <p className="text-xs text-neutral-400">
                  Open only on Fridays in December 2026 — Dec 4, 11, 18, 25.
                </p>
              </div>
              <nav className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-bold text-neutral-400" aria-label="Store sections">
                <button onClick={() => setTab("shop")} className="hover:text-white">Shop</button>
                <button onClick={() => setTab("orders")} className="hover:text-white">My Orders</button>
                <a href="#reviews" className="hover:text-white">Reviews</a>
                <a href="#request" className="hover:text-white">Request a custom service</a>
              </nav>
              <p className="mt-6 text-xs text-neutral-500">
                Pay on WhatsApp after placing your order. Questions? Chat with us on WhatsApp.
              </p>
            </div>
          </footer>
        </>
      )}

      {/* ============ SHOP TAB ============ */}
      {tab === "shop" && (
        <main className="mx-auto max-w-7xl px-4 py-6">
          <h1 className="text-xl font-black sm:text-2xl">Shop</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {visibleProducts.length} item{visibleProducts.length === 1 ? "" : "s"}
            {storeOpen ? " — open now" : " — opens Friday"}
          </p>
          <div className="mt-4">{chipsRow}</div>
          {visibleProducts.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No products match your search.
            </p>
          ) : (
            <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {visibleProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  p={p}
                  qty={cart[p.id] ?? 0}
                  storeOpen={storeOpen}
                  className="w-full"
                  onAdd={addToCartWithLoading}
                  onSetQty={setQty}
                  onOpen={openDetail}
                />
              ))}
            </div>
          )}
        </main>
      )}

      {/* ============ MY ORDERS TAB ============ */}
      {tab === "orders" && (
        <main className="mx-auto max-w-2xl px-4 py-6">
          <h1 className="text-xl font-black sm:text-2xl">My Orders</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Enter your order ID (from your order confirmation) or the WhatsApp number you ordered with.
          </p>
          <div className="mt-4 flex gap-2">
            <input
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") lookupOrder();
              }}
              placeholder="Order ID (ord_…) or WhatsApp number"
              className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2.5 text-sm outline-none"
            />
            <button
              onClick={lookupOrder}
              disabled={lookupBusy}
              className="shrink-0 rounded-full bg-black px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60"
            >
              {lookupBusy ? "Finding…" : "Find my order"}
            </button>
          </div>
          {lookupMsg && <p className="mt-3 text-sm font-semibold">{lookupMsg}</p>}
          {lookupOrders.map((o) => (
            <div key={o.id} className="mt-4 rounded-2xl border border-neutral-200 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-black">Order {o.id}</p>
                  <p className="text-xs text-neutral-500">
                    {new Date(o.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-lime px-3 py-1 text-[11px] font-black text-black">
                  {o.status}
                </span>
              </div>
              <div className="mt-3 space-y-1 border-t border-neutral-100 pt-3">
                {o.items.map((it, i) => (
                  <div key={i} className="flex justify-between gap-2 text-sm">
                    <span className="font-semibold">{it.name} × {it.qty}</span>
                    <span className="shrink-0 font-bold">{formatNaira(it.price_kobo * it.qty)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-between border-t border-neutral-100 pt-3 text-sm font-black">
                <span>Total</span>
                <span>{formatNaira(o.total_kobo)}</span>
              </div>
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hello Deltastore! I have a question about my order ${o.id}.`)}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 block rounded-full bg-[#25D366] py-2.5 text-center text-sm font-black text-white"
              >
                Ask about this order on WhatsApp
              </a>
            </div>
          ))}
        </main>
      )}

      {/* Floating WhatsApp button — above the bottom nav */}
      <a
        href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello Deltastore! I have a question about the Black Friday Store.")}`}
        target="_blank"
        rel="noreferrer"
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg"
        aria-label="Chat on WhatsApp"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7">
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Zm0 2a8 8 0 1 1-4.1 14.9l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 0 1 12 4Zm-3.6 4.6c-.2 0-.5.1-.7.4-.2.3-.9.9-.9 2.1s.9 2.4 1.1 2.6c.1.2 1.9 2.9 4.6 4 .6.3 1.1.4 1.5.6.6.2 1.2.2 1.6.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.3-.2-.7-.4l-1.9-.9c-.3-.2-.6-.1-.9.3l-.5.6c-.2.2-.3.2-.6.1-.3-.2-1.2-.4-2.2-1.4-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6l.5-.6c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.1c-.2-.5-.4-.5-.7-.5Z" />
        </svg>
      </a>

      {/* Bottom navigation — always visible, like an app */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 backdrop-blur" aria-label="App navigation">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          <button
            onClick={() => setTab("home")}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold ${tab === "home" ? "text-black" : "text-neutral-400"}`}
            aria-label="Home"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
            </svg>
            Home
            {tab === "home" && <span className="h-1 w-6 rounded-full bg-lime" />}
          </button>
          <button
            onClick={() => setTab("shop")}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold ${tab === "shop" ? "text-black" : "text-neutral-400"}`}
            aria-label="Shop"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            Shop
            {tab === "shop" && <span className="h-1 w-6 rounded-full bg-lime" />}
          </button>
          <button
            onClick={() => setCartOpen(true)}
            className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold ${cartOpen ? "text-black" : "text-neutral-400"}`}
            aria-label="Cart"
          >
            <span className="relative">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
                <path d="M6 7h12l1.5 13.5a1 1 0 0 1-1 1.1H5.5a1 1 0 0 1-1-1.1L6 7Z" />
                <path d="M9 10V6a3 3 0 0 1 6 0v4" />
              </svg>
              {cartCount > 0 && (
                <span className="absolute -right-2 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-lime text-[11px] font-black text-black">
                  {cartCount}
                </span>
              )}
            </span>
            Cart
            {cartOpen && <span className="h-1 w-6 rounded-full bg-lime" />}
          </button>
          <button
            onClick={() => setTab("orders")}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold ${tab === "orders" ? "text-black" : "text-neutral-400"}`}
            aria-label="My Orders"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
              <path d="M8 3h8a2 2 0 0 1 2 2v16l-3-2-2 2-2-2-2 2-3-2V5a2 2 0 0 1 2-2Z" />
              <path d="M9 8h6M9 12h6" />
            </svg>
            My Orders
            {tab === "orders" && <span className="h-1 w-6 rounded-full bg-lime" />}
          </button>
        </div>
      </nav>

      {/* Cart bottom sheet (slides up from the bottom) */}
      {cartOpen && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setCartOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl">
            <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-neutral-200" />
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3">
              <h2 className="text-lg font-black">Your cart</h2>
              <button onClick={() => setCartOpen(false)} className="text-2xl font-black" aria-label="Close cart">×</button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {cartEntries.length === 0 && (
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
              <div className="mt-4 border-t border-neutral-200 pt-4">
                <div className="flex justify-between text-sm font-bold">
                  <span>Total</span>
                  <span>{formatNaira(cartTotal)}</span>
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
                {/* Payment method */}
                <p className="mt-4 text-sm font-bold">Payment method</p>
                <div className="mt-2 grid gap-2">
                  <button
                    type="button"
                    onClick={() => setPayMethod("whatsapp")}
                    className={`rounded-2xl border px-4 py-3 text-left text-sm font-bold ${
                      payMethod === "whatsapp" ? "border-black bg-lime/40" : "border-neutral-300"
                    }`}
                  >
                    Pay on WhatsApp
                    <span className="block text-xs font-semibold text-neutral-500">
                      Confirm and pay in the WhatsApp chat.
                    </span>
                  </button>
                  {lagosLifeOn && (
                    <button
                      type="button"
                      onClick={() => setPayMethod("lagos_life")}
                      className={`rounded-2xl border px-4 py-3 text-left text-sm font-bold ${
                        payMethod === "lagos_life" ? "border-black bg-lime/40" : "border-neutral-300"
                      }`}
                    >
                      Pay with Lagos Life money
                      <span className="mt-1 block text-xs font-semibold text-neutral-500">
                        {cartLagosItems.map((e) => (
                          <span key={e.product!.id} className="block">
                            {e.product!.name}: {e.product!.lagos_life_price!.trim()}
                            {e.qty > 1 ? ` × ${e.qty}` : ""}
                          </span>
                        ))}
                      </span>
                    </button>
                  )}
                </div>
                {checkoutError && <p className="mt-2 text-sm font-semibold text-red-600">{checkoutError}</p>}
                <button
                  onClick={placeOrder}
                  disabled={placingOrder || (!storeOpen && cartEntries.length === 0)}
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
          </div>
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
            {orderSuccess.payMethod === "lagos_life" ? (
              <p className="mt-2 text-sm text-neutral-600">
                You chose to pay with Lagos Life money. Tap below to message us on WhatsApp and confirm your payment.
              </p>
            ) : (
              <p className="mt-2 text-sm text-neutral-600">
                Pay on WhatsApp to confirm your order.
              </p>
            )}
            <a
              href={whatsappOrderLink(orderSuccess, orderSuccess.payMethod)}
              target="_blank"
              rel="noreferrer"
              className="mt-4 block rounded-full bg-[#25D366] py-3 text-sm font-black text-white"
            >
              {orderSuccess.payMethod === "lagos_life" ? "Confirm on WhatsApp" : "Pay on WhatsApp"}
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

      {/* Product detail — opened by tapping a product */}
      {detailProduct && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDetailProduct(null)} />
          <div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[92vh] w-full max-w-lg flex-col overflow-y-auto rounded-t-3xl bg-white shadow-xl">
            <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-neutral-200" />
            <div className="flex items-center justify-between px-5 pb-1 pt-3">
              <span className="rounded-full bg-lime px-3 py-1 text-[11px] font-black text-black">
                {detailProduct.category}
              </span>
              <button onClick={() => setDetailProduct(null)} className="text-2xl font-black" aria-label="Close product">×</button>
            </div>
            <div className="px-5 pb-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={detailProduct.image_url}
                alt={detailProduct.name}
                width={800}
                height={1000}
                className="aspect-[4/5] w-full rounded-2xl object-cover"
              />
              <h2 className="mt-4 text-xl font-black leading-snug">{detailProduct.name}</h2>
              <div className="mt-2 flex items-baseline gap-2">
                {detailProduct.price_kobo !== null ? (
                  <>
                    <span className="text-2xl font-black">{formatNaira(detailProduct.price_kobo)}</span>
                    {detailProduct.normal_price_kobo && detailProduct.normal_price_kobo > detailProduct.price_kobo && (
                      <span className="text-sm text-neutral-400 line-through">
                        {formatNaira(detailProduct.normal_price_kobo)}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-base font-bold text-neutral-500">Price drops Friday</span>
                )}
              </div>
              {(detailProduct.lagos_life_price ?? "").trim() && (
                <p className="mt-2 inline-block rounded-full bg-lime/60 px-3 py-1 text-sm font-bold text-black">
                  Lagos Life: {detailProduct.lagos_life_price!.trim()}
                </p>
              )}
              {detailProduct.description && (
                <p className="mt-3 text-sm leading-relaxed text-neutral-700">{detailProduct.description}</p>
              )}
              {!storeOpen && (
                <p className="mt-3 text-sm font-semibold text-neutral-500">
                  The store opens Friday — you can add this to your cart when it opens.
                </p>
              )}
              {detailProduct.price_kobo !== null && (
                <div className="mt-4">
                  {(cart[detailProduct.id] ?? 0) === 0 ? (
                    <button
                      onClick={() => addFromDetail(detailProduct.id)}
                      disabled={!storeOpen}
                      className={`w-full rounded-full py-3 text-sm font-black ${
                        storeOpen ? "bg-black text-white" : "cursor-not-allowed bg-neutral-200 text-neutral-500"
                      }`}
                    >
                      {storeOpen ? "Add to Cart" : "Opens Friday"}
                    </button>
                  ) : (
                    <div className="flex items-center justify-between rounded-full border border-neutral-300 px-2 py-1.5">
                      <button onClick={() => setQty(detailProduct.id, (cart[detailProduct.id] ?? 0) - 1)} className="px-4 py-1 text-lg font-black" aria-label="Decrease quantity">−</button>
                      <span className="text-sm font-black">{cart[detailProduct.id]} in cart</span>
                      <button onClick={() => setQty(detailProduct.id, (cart[detailProduct.id] ?? 0) + 1)} className="px-4 py-1 text-lg font-black" aria-label="Increase quantity">+</button>
                    </div>
                  )}
                  {(cart[detailProduct.id] ?? 0) > 0 && (
                    <button
                      onClick={() => {
                        setDetailProduct(null);
                        setCartOpen(true);
                      }}
                      className="mt-2 w-full rounded-full bg-lime py-3 text-sm font-black text-black"
                    >
                      View cart
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Branded loading screen — shown briefly when a product is tapped */}
      {loadingItem && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-white" aria-label="Loading">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/loading.gif" alt="Loading…" width={260} height={260} className="w-[220px] sm:w-[260px]" />
        </div>
      )}
    </div>
  );
}
