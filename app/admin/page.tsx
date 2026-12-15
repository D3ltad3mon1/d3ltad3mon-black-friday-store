"use client";

import { useCallback, useEffect, useState } from "react";
import type { Ad, Order, Product, ServiceRequest } from "@/lib/supabase";
import { formatNaira } from "@/lib/store";

type Tab = "overview" | "products" | "ads" | "orders" | "requests" | "settings";
// Store segments — match storefront sections. "quick" is derived:
// any product whose Friday price beats its normal price (storefront rule).
type Segment = "apps" | "clothing" | "quick" | "gaming";
const SEGMENTS: { id: Segment; label: string; emoji: string; blurb: string; defaultCategory: string }[] = [
  { id: "apps", label: "Apps/Tools", emoji: "🧰", blurb: "Digital tools & services, as they are now.", defaultCategory: "Digital Tools" },
  { id: "clothing", label: "Clothing Store", emoji: "👕", blurb: "Your designs & editions — front + back views, edition, sizes.", defaultCategory: "Clothing" },
  { id: "quick", label: "Quick Sales", emoji: "⚡", blurb: "Discount deals: products whose Friday price is below normal price appear here automatically.", defaultCategory: "General" },
  { id: "gaming", label: "Gaming Hub", emoji: "🎮", blurb: "Gaming PCs & gear — stock and specs in description.", defaultCategory: "Gaming PCs" },
];
function segmentOf(p: Product): Segment {
  const sec = (p.section ?? "apps").toLowerCase();
  return sec === "clothing" || sec === "gaming" ? (sec as Segment) : "apps";
}
function inSegment(p: Product, seg: Segment): boolean {
  if (seg === "quick")
    return !!(p.price_kobo && p.normal_price_kobo && p.price_kobo < p.normal_price_kobo);
  return segmentOf(p) === seg;
}

function nairaToKobo(naira: string): number | null {
  const n = Number(String(naira).replace(/[^0-9.]/g, ""));
  if (!naira.trim() || Number.isNaN(n)) return null;
  return Math.round(n * 100);
}

// Read an image file, shrink it to at most 800px on its longest side and
// return a JPEG data URL. The data URL is stored as the product's image_url,
// so no separate file hosting is needed and the image shows immediately.
function fileToImageDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file is not a readable image."));
      img.onload = () => {
        const max = 800;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not process the image."));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [segment, setSegment] = useState<Segment>("apps");
  const [products, setProducts] = useState<Product[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [force, setForce] = useState<string | null>(null);
  const [lagosLifeEnabled, setLagosLifeEnabled] = useState(false);
  // Admin passcode gate — the panel stays locked until the passcode is entered.
  // Remembered for this browser session only (sessionStorage).
  const [unlocked, setUnlocked] = useState(false);
  const [passInput, setPassInput] = useState("");
  const [passError, setPassError] = useState("");

  useEffect(() => {
    try {
      if (sessionStorage.getItem("bfs_admin_unlocked") === "1") setUnlocked(true);
    } catch {
      /* storage unavailable — stay locked */
    }
  }, []);

  function tryUnlock() {
    const entered = passInput.replace(/[\s-]/g, "");
    if (entered === "08078074747") {
      try {
        sessionStorage.setItem("bfs_admin_unlocked", "1");
        // Keep the passcode for this browser session only. The admin page
        // sends it automatically on every admin API call, so Craig types
        // it once to unlock and never again while he works.
        sessionStorage.setItem("bfs_admin_passcode", entered);
      } catch {
        /* ignore */
      }
      setUnlocked(true);
      setPassError("");
      setPassInput("");
    } else {
      setPassError("Wrong passcode. Try again.");
    }
  }

  function lockAdmin() {
    try {
      sessionStorage.removeItem("bfs_admin_unlocked");
      sessionStorage.removeItem("bfs_admin_passcode");
    } catch {
      /* ignore */
    }
    setUnlocked(false);
    setPassInput("");
    setPassError("");
  }

  // Admin API calls go through here so the passcode header is attached
  // automatically — no typing it again for each add/edit.
  function adminFetch(input: string, init?: RequestInit): Promise<Response> {
    let passcode = "";
    try {
      passcode = sessionStorage.getItem("bfs_admin_passcode") ?? "";
    } catch {
      /* ignore */
    }
    return fetch(input, {
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        "x-admin-passcode": passcode,
      },
    });
  }
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [normalDrafts, setNormalDrafts] = useState<Record<string, string>>({});
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  const [descDrafts, setDescDrafts] = useState<Record<string, string>>({});
  // Lagos Life price per product (plain text Craig types; empty = hidden on the store).
  const [lagosDrafts, setLagosDrafts] = useState<Record<string, string>>({});
  const [sectionDrafts, setSectionDrafts] = useState<Record<string, string>>({});
  const [editionDrafts, setEditionDrafts] = useState<Record<string, string>>({});
  const [sizesDrafts, setSizesDrafts] = useState<Record<string, string>>({});
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Design");
  const [newPrice, setNewPrice] = useState("");
  const [newImage, setNewImage] = useState("");
  const [newUpload, setNewUpload] = useState("");
  const [uploadingNew, setUploadingNew] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [newDesc, setNewDesc] = useState("");
  const [newLagos, setNewLagos] = useState("");
  const [newSection, setNewSection] = useState("apps");
  const [newEdition, setNewEdition] = useState("");
  const [newSizes, setNewSizes] = useState("");
  const [newStock, setNewStock] = useState("");
  const [newNormalPrice, setNewNormalPrice] = useState("");
  const [newExtraImages, setNewExtraImages] = useState<string[]>([]);
  const [newAdTitle, setNewAdTitle] = useState("");
  const [newAdImage, setNewAdImage] = useState("");
  const [newAdUpload, setNewAdUpload] = useState("");
  const [newAdLink, setNewAdLink] = useState("");
  const [uploadingAd, setUploadingAd] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pr, ad, or, rq, st] = await Promise.all([
        adminFetch("/api/admin/products").then((r) => r.json()),
        adminFetch("/api/admin/ads").then((r) => r.json()),
        adminFetch("/api/orders").then((r) => r.json()),
        adminFetch("/api/requests").then((r) => r.json()),
        adminFetch("/api/settings").then((r) => r.json()),
      ]);
      if (pr.products) {
        setProducts(pr.products);
        const pd: Record<string, string> = {};
        const nd: Record<string, string> = {};
        const nm: Record<string, string> = {};
        const dd: Record<string, string> = {};
        const lg: Record<string, string> = {};
        const sec: Record<string, string> = {};
        const ed: Record<string, string> = {};
        const sz: Record<string, string> = {};
        const stk: Record<string, string> = {};
        for (const p of pr.products as Product[]) {
          pd[p.id] = p.price_kobo === null ? "" : String(Math.round(p.price_kobo / 100));
          nd[p.id] = p.normal_price_kobo === null ? "" : String(Math.round(p.normal_price_kobo / 100));
          nm[p.id] = p.name;
          dd[p.id] = p.description ?? "";
          lg[p.id] = p.lagos_life_price ?? "";
          sec[p.id] = p.section ?? "apps";
          ed[p.id] = p.edition ?? "";
          sz[p.id] = Array.isArray(p.sizes) ? p.sizes.join(", ") : "";
          stk[p.id] = p.stock === null || p.stock === undefined ? "" : String(p.stock);
        }
        setPriceDrafts(pd);
        setNormalDrafts(nd);
        setNameDrafts(nm);
        setDescDrafts(dd);
        setLagosDrafts(lg);
        setSectionDrafts(sec);
        setEditionDrafts(ed);
        setSizesDrafts(sz);
        setStockDrafts(stk);
      }
      if (ad.ads) setAds(ad.ads);
      if (or.orders) setOrders(or.orders);
      if (rq.requests) setRequests(rq.requests);
      const mode = (st.settings?.force as { mode?: string } | undefined)?.mode ?? null;
      setForce(mode);
      const ll = st.settings?.lagos_life as { enabled?: boolean } | undefined;
      setLagosLifeEnabled(!!ll?.enabled);
    } catch {
      setMsg("Could not load the admin data. Check your connection and refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveProduct(p: Product) {
    const price_kobo = nairaToKobo(priceDrafts[p.id] ?? "");
    const normal_price_kobo = nairaToKobo(normalDrafts[p.id] ?? "");
    const name = (nameDrafts[p.id] ?? "").trim() || p.name;
    const description = (descDrafts[p.id] ?? p.description ?? "").trim().slice(0, 500);
    const lagos_life_price = (lagosDrafts[p.id] ?? "").trim().slice(0, 40);
    const r = await adminFetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: p.id, name, price_kobo, normal_price_kobo, description, lagos_life_price,
        section: sectionDrafts[p.id] ?? p.section ?? "apps",
        edition: (editionDrafts[p.id] ?? "").trim() || null,
        sizes: (sizesDrafts[p.id] ?? "").split(",").map((x) => x.trim()).filter(Boolean),
        stock: (stockDrafts[p.id] ?? "").trim() === "" ? null : Math.max(0, Math.floor(Number(stockDrafts[p.id]))),
      }),
    });
    const j = await r.json();
    if (!r.ok) {
      setMsg(j.error || "Could not save the product.");
      return;
    }
    setMsg(`Saved ${name}.`);
    loadAll();
  }

  async function toggleHidden(p: Product) {
    await adminFetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: p.id, hidden: !p.hidden }),
    });
    loadAll();
  }

  async function deleteProduct(p: Product) {
    if (!window.confirm(`Delete ${p.name}? This cannot be undone.`)) return;
    await adminFetch(`/api/admin/products?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    setMsg(`${p.name} deleted.`);
    loadAll();
  }

  async function addProduct() {
    if (segment === "quick") {
      const fri = nairaToKobo(newPrice), nor = nairaToKobo(newNormalPrice);
      if (!fri || !nor || fri >= nor) {
        setMsg("Quick Sales needs a Friday price LOWER than the normal price — set both, then add.");
        return;
      }
    }
    if (!newName.trim()) {
      setMsg("Give the new product a name.");
      return;
    }
    const r = await adminFetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        category: newCategory,
        price_kobo: nairaToKobo(newPrice),
        image_url: newUpload || newImage.trim(),
        description: newDesc.trim(),
        lagos_life_price: newLagos.trim(),
        normal_price_kobo: nairaToKobo(newNormalPrice),
        section: segment === "quick" ? "apps" : segment,
        edition: newEdition.trim() || null,
        sizes: newSizes.split(",").map((x) => x.trim()).filter(Boolean),
        images: newExtraImages,
        stock: newStock.trim() === "" ? null : Math.max(0, Math.floor(Number(newStock))),
      }),
    });
    const j = await r.json();
    if (!r.ok) {
      setMsg(j.error || "Could not add the product.");
      return;
    }
    setMsg(`${newName.trim()} added to ${SEGMENTS.find((x) => x.id === segment)?.label}.`);
    setNewName("");
    setNewPrice("");
    setNewImage("");
    setNewUpload("");
    setNewDesc("");
    setNewLagos("");
    setNewEdition("");
    setNewSizes("");
    setNewStock("");
    setNewNormalPrice("");
    setNewExtraImages([]);
    loadAll();
  }

  async function onNewImageFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMsg("Pick an image file (JPG or PNG).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMsg("That image is too big — pick one under 8 MB.");
      return;
    }
    setUploadingNew(true);
    try {
      const dataUrl = await fileToImageDataUrl(file);
      setNewUpload(dataUrl);
      setMsg("Image ready — it will be saved when you add the product.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not use that image.");
    } finally {
      setUploadingNew(false);
    }
  }

  async function onChangeProductImage(p: Product, file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMsg("Pick an image file (JPG or PNG).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMsg("That image is too big — pick one under 8 MB.");
      return;
    }
    setUploadingId(p.id);
    try {
      const dataUrl = await fileToImageDataUrl(file);
      const r = await adminFetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, image_url: dataUrl }),
      });
      const j = await r.json();
      if (!r.ok) {
        setMsg(j.error || "Could not save the image.");
        return;
      }
      setMsg(`Image updated for ${p.name}.`);
      loadAll();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not use that image.");
    } finally {
      setUploadingId(null);
    }
  }

  async function onExtraImageFiles(files: FileList | null) {
    if (!files) return;
    const urls: string[] = [];
    for (const file of Array.from(files).slice(0, 7)) {
      if (!file.type.startsWith("image/")) continue;
      try { urls.push(await fileToImageDataUrl(file)); } catch { /* skip */ }
    }
    if (urls.length) {
      setNewExtraImages((prev) => [...prev, ...urls].slice(0, 7));
      setMsg(`${urls.length} extra view(s) ready — for clothing, first extra = BACK view.`);
    }
  }

  async function onAddProductView(p: Product, file: File | undefined) {
    if (!file) return;
    try {
      const dataUrl = await fileToImageDataUrl(file);
      const images = [...(Array.isArray(p.images) ? p.images : []), dataUrl].slice(0, 7);
      const r = await adminFetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, images }),
      });
      const j = await r.json();
      if (!r.ok) { setMsg(j.error || "Could not add the view."); return; }
      setMsg(`View added to ${p.name} (${images.length + 1} images total).`);
      loadAll();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not use that image.");
    }
  }

  async function addAd() {
    if (!newAdUpload && !newAdImage.trim()) {
      setMsg("Add an image for the ad first — upload one or paste an image URL.");
      return;
    }
    const r = await adminFetch("/api/admin/ads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newAdTitle.trim(),
        image_url: newAdUpload || newAdImage.trim(),
        link_url: newAdLink.trim(),
      }),
    });
    const j = await r.json();
    if (!r.ok) {
      setMsg(j.error || "Could not add the ad.");
      return;
    }
    setMsg("Ad added — it shows in the slideshow on the store.");
    setNewAdTitle("");
    setNewAdImage("");
    setNewAdUpload("");
    setNewAdLink("");
    loadAll();
  }

  async function onNewAdImageFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMsg("Pick an image file (JPG or PNG).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMsg("That image is too big — pick one under 8 MB.");
      return;
    }
    setUploadingAd(true);
    try {
      const dataUrl = await fileToImageDataUrl(file);
      setNewAdUpload(dataUrl);
      setMsg("Image ready — it will be saved when you add the ad.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not use that image.");
    } finally {
      setUploadingAd(false);
    }
  }

  async function toggleAdHidden(a: Ad) {
    await adminFetch("/api/admin/ads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, hidden: !a.hidden }),
    });
    loadAll();
  }

  async function deleteAd(a: Ad) {
    if (!window.confirm(`Delete this ad? This cannot be undone.`)) return;
    await adminFetch(`/api/admin/ads?id=${encodeURIComponent(a.id)}`, { method: "DELETE" });
    setMsg("Ad deleted.");
    loadAll();
  }

  async function setOrderStatus(o: Order, status: string) {
    await adminFetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: o.id, status }),
    });
    loadAll();
  }

  async function setRequestStatus(rq: ServiceRequest, status: string) {
    await adminFetch("/api/admin/requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rq.id, status }),
    });
    loadAll();
  }

  async function setForceMode(mode: string | null) {
    await adminFetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "force", value: { mode } }),
    });
    setForce(mode);
    setMsg(mode === "open" ? "Store forced OPEN." : mode === "closed" ? "Store forced CLOSED." : "Force cleared — store open every day as normal.");
  }

  // "Pay with Lagos Life money" — just an on/off switch now.
  // The amount is set per product in the Products tab (Lagos Life price);
  // a product with no Lagos Life price shows nothing on the store.
  // Stored in bfs_settings under key "lagos_life" as { enabled }.
  async function saveLagosLife() {
    await adminFetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "lagos_life", value: { enabled: lagosLifeEnabled } }),
    });
    setMsg(
      lagosLifeEnabled
        ? "Lagos Life payment is ON — set each product's Lagos Life price in the Products tab."
        : "Lagos Life payment is OFF."
    );
  }

  const liveProducts = products.filter((p) => !p.hidden);
  const revenue = orders.reduce((s, o) => s + o.total_kobo, 0);
  const needsAttention = [
    ...products.filter((p) => p.price_kobo === null).map((p) => `Price not set: ${p.name}`),
    ...orders.filter((o) => o.status === "placed").map((o) => `New order ${o.id} — ${formatNaira(o.total_kobo)}`),
    ...requests.filter((r) => r.status === "new").map((r) => `New custom request from ${r.name || "a visitor"}`),
  ];

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "products", label: "Products" },
    { id: "ads", label: "Ads" },
    { id: "orders", label: "Orders" },
    { id: "requests", label: "Requests" },
    { id: "settings", label: "Store settings" },
  ];

  // Passcode gate — nothing behind this point renders until unlocked.
  if (!unlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-100 p-4 text-neutral-900">
        <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-sm">
          <span className="bg-lime px-2 py-1 text-sm font-black text-black">Deltastore</span>
          <h1 className="mt-4 text-xl font-black">Admin — enter passcode</h1>
          <p className="mt-1 text-sm text-neutral-600">This area is locked. Enter the passcode to continue.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              tryUnlock();
            }}
            className="mt-4"
          >
            <input
              value={passInput}
              onChange={(e) => setPassInput(e.target.value)}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Passcode"
              autoFocus
              className="w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-sm outline-none"
            />
            {passError && <p className="mt-2 text-sm font-semibold text-red-600">{passError}</p>}
            <button type="submit" className="mt-3 w-full rounded-full bg-black py-3 text-sm font-black text-white">
              Unlock admin
            </button>
          </form>
          <a href="/" className="mt-4 block text-center text-sm font-bold text-neutral-500">
            ← Back to store
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-neutral-100 text-neutral-900 md:flex-row">
      {/* Sidebar — desktop only; phones get the top bar below */}
      <aside className="hidden w-64 shrink-0 bg-neutral-900 p-4 text-white md:block">
        <div className="px-2 py-3">
          <span className="bg-lime px-2 py-1 text-sm font-black text-black">Deltastore</span>
          <p className="mt-2 text-[11px] font-bold tracking-widest text-neutral-400">ADMIN CONSOLE</p>
          <p className="text-[11px] text-neutral-500">Black Friday Store</p>
        </div>
        <nav className="mt-4 space-y-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`block w-full rounded-lg px-3 py-2.5 text-left text-sm font-bold ${
                tab === t.id ? "bg-lime text-black" : "text-neutral-300 hover:bg-neutral-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <a
          href="/"
          className="mt-6 block rounded-lg border border-neutral-700 px-3 py-2.5 text-center text-sm font-bold text-neutral-300"
        >
          View store →
        </a>
        <button
          onClick={lockAdmin}
          className="mt-2 block w-full rounded-lg border border-neutral-700 px-3 py-2.5 text-center text-sm font-bold text-neutral-300"
        >
          Lock admin
        </button>
        <p className="mt-6 px-2 text-[11px] leading-relaxed text-neutral-500">
          This admin is a separate site from the shop. Customers never see it.
        </p>
      </aside>

      {/* Top bar — phones only, like the shop's header */}
      <header className="sticky top-0 z-10 bg-neutral-900 text-white md:hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-3">
          <span className="bg-lime px-2 py-1 text-sm font-black text-black">Deltastore</span>
          <a href="/" className="rounded-full border border-neutral-700 px-3 py-1.5 text-xs font-bold text-neutral-300">
            View store →
          </a>
        </div>
        <nav className="flex gap-1.5 overflow-x-auto px-3 pb-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold ${
                tab === t.id ? "bg-lime text-black" : "bg-neutral-800 text-neutral-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main */}
      <main className="min-w-0 flex-1 p-3 sm:p-6">
        {msg && (
          <div className="mb-4 rounded-xl bg-lime/60 px-4 py-2.5 text-sm font-semibold text-black">{msg}</div>
        )}
        {loading ? (
          <p className="py-10 text-center text-sm text-neutral-500">Loading…</p>
        ) : (
          <>
            {tab === "overview" && (
              <div>
                <h1 className="text-2xl font-black">Overview</h1>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: "Products live", value: String(liveProducts.length) },
                    { label: "Orders", value: String(orders.length) },
                    { label: "Revenue", value: formatNaira(revenue) },
                    { label: "Requests", value: String(requests.length) },
                  ].map((c) => (
                    <div key={c.label} className="rounded-2xl bg-white p-5 shadow-sm">
                      <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">{c.label}</p>
                      <p className="mt-1 text-2xl font-black">{c.value}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
                  <h2 className="text-base font-black">Needs attention</h2>
                  {needsAttention.length === 0 ? (
                    <p className="mt-2 text-sm text-neutral-500">Nothing needs attention.</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {needsAttention.map((n, i) => (
                        <li key={i} className="text-sm">• {n}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
                  <h2 className="text-base font-black">Sale control</h2>
                  <p className="mt-1 text-sm text-neutral-600">
                    The store is open every day; Fridays are discount-price days. Force-closed is only for emergencies.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => setForceMode("open")}
                      className={`rounded-full px-4 py-2 text-sm font-bold ${force === "open" ? "bg-lime text-black" : "bg-neutral-200"}`}
                    >
                      Force open
                    </button>
                    <button
                      onClick={() => setForceMode("closed")}
                      className={`rounded-full px-4 py-2 text-sm font-bold ${force === "closed" ? "bg-black text-white" : "bg-neutral-200"}`}
                    >
                      Force closed
                    </button>
                    <button
                      onClick={() => setForceMode(null)}
                      className={`rounded-full px-4 py-2 text-sm font-bold ${force === null ? "bg-lime text-black" : "bg-neutral-200"}`}
                    >
                      Open every day (normal)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === "products" && (
              <div>
                <h1 className="text-2xl font-black">Products by segment</h1>
                <p className="mt-1 text-sm text-neutral-600">
                  Each segment is managed separately, like the store. NORMAL price shows daily, FRIDAY price applies on Fridays.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4" role="tablist" aria-label="Product segments">
                  {SEGMENTS.map((seg) => {
                    const count = products.filter((p) => inSegment(p, seg.id)).length;
                    const active = segment === seg.id;
                    return (
                      <button key={seg.id} role="tab" aria-selected={active}
                        onClick={() => { setSegment(seg.id); setNewSection(seg.id === "quick" ? "apps" : seg.id); setNewCategory(seg.defaultCategory); }}
                        className={`rounded-2xl p-4 text-left shadow-sm transition ${active ? "bg-black text-white" : "bg-white hover:bg-neutral-50"}`}>
                        <span className="text-2xl">{seg.emoji}</span>
                        <span className="mt-1 flex items-center gap-2 text-sm font-black">
                          {seg.label}
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-black ${active ? "bg-lime text-black" : "bg-neutral-200 text-neutral-700"}`}>{count}</span>
                        </span>
                        <span className={`mt-0.5 block text-[11px] leading-snug ${active ? "text-neutral-300" : "text-neutral-500"}`}>{seg.blurb}</span>
                      </button>
                    );
                  })}
                </div>
                <h2 className="mt-6 text-lg font-black">
                  {SEGMENTS.find((x) => x.id === segment)?.emoji} {SEGMENTS.find((x) => x.id === segment)?.label}
                  <span className="ml-2 rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-black">{products.filter((p) => inSegment(p, segment)).length}</span>
                </h2>
                {products.filter((p) => inSegment(p, segment)).length === 0 && (
                  <p className="mt-3 rounded-2xl bg-white p-5 text-sm text-neutral-500 shadow-sm">
                    Nothing in this segment yet — add the first item below and it lands here automatically.
                    {(segment === "clothing" || segment === "gaming") ? " The store shows Coming Soon for this segment until then." : ""}
                  </p>
                )}
                <div className="mt-4 hidden overflow-x-auto rounded-2xl bg-white shadow-sm md:block">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-neutral-200 text-xs uppercase tracking-wider text-neutral-500">
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Friday price (₦)</th>
                        <th className="px-4 py-3">Normal price (₦)</th>
                        <th className="px-4 py-3">Lagos Life price</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.filter((p) => inSegment(p, segment)).map((p) => (
                        <tr key={p.id} className="border-b border-neutral-100 align-top">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={p.image_url} alt={p.name} className="h-12 w-12 rounded-lg object-cover" />
                              <div>
                                <input
                                  value={nameDrafts[p.id] ?? p.name}
                                  onChange={(e) => setNameDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                                  className="w-full max-w-[220px] rounded-lg border border-neutral-300 px-2 py-1 text-sm font-bold"
                                />
                                <textarea
                                  value={descDrafts[p.id] ?? p.description ?? ""}
                                  onChange={(e) => setDescDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                                  rows={2}
                                  maxLength={500}
                                  placeholder="Description"
                                  className="mt-1 w-full max-w-[220px] rounded-lg border border-neutral-300 px-2 py-1 text-xs text-neutral-600"
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <p>{p.category}</p>
                            <select value={sectionDrafts[p.id] ?? p.section ?? "apps"}
                              onChange={(e) => setSectionDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                              className="mt-1 rounded-lg border border-neutral-300 px-2 py-1 text-xs">
                              <option value="apps">Apps/Tools</option>
                              <option value="clothing">Clothing</option>
                              <option value="gaming">Gaming</option>
                            </select>
                            <input value={editionDrafts[p.id] ?? ""} onChange={(e) => setEditionDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                              placeholder="Edition (optional)" className="mt-1 w-32 rounded-lg border border-neutral-300 px-2 py-1 text-xs" />
                            <input value={sizesDrafts[p.id] ?? ""} onChange={(e) => setSizesDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                              placeholder="Sizes S, M, L" className="mt-1 w-32 rounded-lg border border-neutral-300 px-2 py-1 text-xs" />
                            <input value={stockDrafts[p.id] ?? ""} onChange={(e) => setStockDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                              placeholder="Stock" inputMode="numeric" className="mt-1 w-20 rounded-lg border border-neutral-300 px-2 py-1 text-xs" />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              value={priceDrafts[p.id] ?? ""}
                              onChange={(e) => setPriceDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                              placeholder="Not set"
                              inputMode="numeric"
                              className="w-24 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              value={normalDrafts[p.id] ?? ""}
                              onChange={(e) => setNormalDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                              placeholder="—"
                              inputMode="numeric"
                              className="w-24 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              value={lagosDrafts[p.id] ?? ""}
                              onChange={(e) => setLagosDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                              placeholder="—"
                              className="w-24 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                            />
                            <p className="mt-0.5 text-[11px] text-neutral-400">Empty = hidden</p>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${p.hidden ? "bg-neutral-200 text-neutral-600" : "bg-lime/60 text-black"}`}>
                              {p.hidden ? "Hidden" : "Live"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button onClick={() => saveProduct(p)} className="rounded-full bg-black px-3 py-1.5 text-xs font-bold text-white">
                                Save
                              </button>
                              <button onClick={() => toggleHidden(p)} className="rounded-full bg-neutral-200 px-3 py-1.5 text-xs font-bold">
                                {p.hidden ? "Show" : "Hide"}
                              </button>
                              <button onClick={() => deleteProduct(p)} className="rounded-full bg-red-100 px-3 py-1.5 text-xs font-bold text-red-700">
                                Delete
                              </button>
                              <label className="cursor-pointer rounded-full bg-neutral-200 px-3 py-1.5 text-xs font-bold">
                                {uploadingId === p.id ? "Uploading…" : "Change image"}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    onChangeProductImage(p, e.target.files?.[0]);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Product cards — phones only, instead of the wide table */}
                <div className="mt-4 space-y-3 md:hidden">
                  {products.filter((p) => inSegment(p, segment)).map((p) => (
                    <div key={p.id} className="rounded-2xl bg-white p-4 shadow-sm">
                      <div className="flex items-start gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.image_url} alt={p.name} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                        <div className="min-w-0 flex-1">
                          <input
                            value={nameDrafts[p.id] ?? p.name}
                            onChange={(e) => setNameDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                            className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-sm font-bold"
                          />
                          <p className="text-xs text-neutral-500">{p.category}</p>
                          <textarea
                            value={descDrafts[p.id] ?? p.description ?? ""}
                            onChange={(e) => setDescDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                            rows={2}
                            maxLength={500}
                            placeholder="Description"
                            className="mt-1 w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-xs text-neutral-600"
                          />
                          <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${p.hidden ? "bg-neutral-200 text-neutral-600" : "bg-lime/60 text-black"}`}>
                            {p.hidden ? "Hidden" : "Live"}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <label className="text-xs font-bold text-neutral-500">
                          Friday price (₦)
                          <input
                            value={priceDrafts[p.id] ?? ""}
                            onChange={(e) => setPriceDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                            placeholder="Not set"
                            inputMode="numeric"
                            className="mt-1 w-full rounded-lg border border-neutral-300 px-2.5 py-2 text-sm font-normal text-neutral-900"
                          />
                        </label>
                        <label className="text-xs font-bold text-neutral-500">
                          Normal price (₦)
                          <input
                            value={normalDrafts[p.id] ?? ""}
                            onChange={(e) => setNormalDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                            placeholder="—"
                            inputMode="numeric"
                            className="mt-1 w-full rounded-lg border border-neutral-300 px-2.5 py-2 text-sm font-normal text-neutral-900"
                          />
                        </label>
                      </div>
                      <label className="mt-2 block text-xs font-bold text-neutral-500">
                        Lagos Life price (leave empty to hide it on the store)
                        <input
                          value={lagosDrafts[p.id] ?? ""}
                          onChange={(e) => setLagosDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                          placeholder="e.g. 5000"
                          className="mt-1 w-full rounded-lg border border-neutral-300 px-2.5 py-2 text-sm font-normal text-neutral-900"
                        />
                      </label>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <label className="text-xs font-bold text-neutral-500">
                          Section
                          <select value={sectionDrafts[p.id] ?? p.section ?? "apps"}
                            onChange={(e) => setSectionDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                            className="mt-1 w-full rounded-lg border border-neutral-300 px-2.5 py-2 text-sm font-normal text-neutral-900">
                            <option value="apps">Apps/Tools</option>
                            <option value="clothing">Clothing Store</option>
                            <option value="gaming">Gaming Hub</option>
                          </select>
                        </label>
                        <label className="text-xs font-bold text-neutral-500">
                          Edition (clothing, optional)
                          <input value={editionDrafts[p.id] ?? ""} onChange={(e) => setEditionDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                            placeholder="e.g. Edition 1 — empty = normal design"
                            className="mt-1 w-full rounded-lg border border-neutral-300 px-2.5 py-2 text-sm font-normal text-neutral-900" />
                        </label>
                        <label className="text-xs font-bold text-neutral-500">
                          Sizes (comma separated)
                          <input value={sizesDrafts[p.id] ?? ""} onChange={(e) => setSizesDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                            placeholder="S, M, L, XL"
                            className="mt-1 w-full rounded-lg border border-neutral-300 px-2.5 py-2 text-sm font-normal text-neutral-900" />
                        </label>
                        <label className="text-xs font-bold text-neutral-500">
                          Stock (optional)
                          <input value={stockDrafts[p.id] ?? ""} onChange={(e) => setStockDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                            placeholder="Leave empty = no badge" inputMode="numeric"
                            className="mt-1 w-full rounded-lg border border-neutral-300 px-2.5 py-2 text-sm font-normal text-neutral-900" />
                        </label>
                      </div>
                      <p className="mt-2 text-[11px] text-neutral-400">
                        Images: {1 + (Array.isArray(p.images) ? p.images.length : 0)} (front{(Array.isArray(p.images) && p.images.length) ? " + back/more" : " only — add the back view"})
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <button onClick={() => saveProduct(p)} className="rounded-full bg-black px-3.5 py-2 text-xs font-bold text-white">
                          Save
                        </button>
                        <label className="cursor-pointer rounded-full bg-lime px-3.5 py-2 text-xs font-bold text-black">
                          Add view (back/side)
                          <input type="file" accept="image/*" className="hidden"
                            onChange={(e) => { onAddProductView(p, e.target.files?.[0]); e.target.value = ""; }} />
                        </label>
                        <button onClick={() => toggleHidden(p)} className="rounded-full bg-neutral-200 px-3.5 py-2 text-xs font-bold">
                          {p.hidden ? "Show" : "Hide"}
                        </button>
                        <button onClick={() => deleteProduct(p)} className="rounded-full bg-red-100 px-3.5 py-2 text-xs font-bold text-red-700">
                          Delete
                        </button>
                        <label className="cursor-pointer rounded-full bg-neutral-200 px-3.5 py-2 text-xs font-bold">
                          {uploadingId === p.id ? "Uploading…" : "Change image"}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              onChangeProductImage(p, e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
                  <h2 className="text-base font-black">Add to {SEGMENTS.find((x) => x.id === segment)?.label}</h2>
                  <p className="mt-1 text-xs text-neutral-500">{segment === "clothing" ? "Front image = main upload, BACK = first extra view. Edition optional (empty = normal design), sizes like S, M, L, XL." : segment === "quick" ? "Set BOTH prices: Friday price must be lower than normal — that discount is what puts it in Quick Sales." : segment === "gaming" ? "Gaming PC/gear: stock count + specs in the description; extra views for angles." : "Apps/Tools item — Friday + normal prices, Lagos Life optional."}</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Product name" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                    <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="rounded-xl border border-neutral-300 px-3 py-2 text-sm">
                      {["Design", "Calls", "AI Tools", "Digital Tools", "Websites", "Clothing", "Hoodies", "Tees", "Gaming PCs", "Gaming Gear", "General"].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="Friday/discount price in Naira" inputMode="numeric" className={`rounded-xl border px-3 py-2 text-sm ${segment === "quick" ? "border-black ring-2 ring-lime" : "border-neutral-300"}`} />
                    <input value={newLagos} onChange={(e) => setNewLagos(e.target.value)} placeholder="Lagos Life price (leave empty = hidden)" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                    <div className="flex flex-col gap-2">
                      {newUpload ? (
                        <div className="flex items-center gap-3 rounded-xl border border-neutral-300 px-3 py-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={newUpload} alt="Uploaded preview" className="h-12 w-12 rounded-lg object-cover" />
                          <p className="flex-1 text-xs font-semibold">Image uploaded — ready to save.</p>
                          <button type="button" onClick={() => setNewUpload("")} className="rounded-full bg-neutral-200 px-3 py-1 text-xs font-bold">
                            Remove
                          </button>
                        </div>
                      ) : (
                        <>
                          <label className="cursor-pointer rounded-full bg-black px-4 py-2 text-center text-sm font-bold text-white">
                            {uploadingNew ? "Preparing image…" : "Upload image"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                onNewImageFile(e.target.files?.[0]);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          <input value={newImage} onChange={(e) => setNewImage(e.target.value)} placeholder="Or paste an image URL (e.g. /images/….jpg)" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                        </>
                      )}
                    </div>
                    <p className="rounded-xl bg-neutral-100 px-3 py-2 text-sm font-bold">Segment: {SEGMENTS.find((x) => x.id === segment)?.label}</p>
                    <input value={newNormalPrice} onChange={(e) => setNewNormalPrice(e.target.value)} placeholder="Normal price in Naira (everyday)" inputMode="numeric" className={`rounded-xl border px-3 py-2 text-sm ${segment === "quick" ? "border-black ring-2 ring-lime" : "border-neutral-300"}`} />
                    <input value={newEdition} onChange={(e) => setNewEdition(e.target.value)} placeholder="Edition (clothing only, optional — empty = normal design)" className={`rounded-xl border px-3 py-2 text-sm ${segment === "clothing" ? "border-black ring-2 ring-lime" : "border-neutral-300"}`} />
                    <input value={newSizes} onChange={(e) => setNewSizes(e.target.value)} placeholder="Sizes, comma separated (e.g. S, M, L, XL)" className={`rounded-xl border px-3 py-2 text-sm ${segment === "clothing" ? "border-black ring-2 ring-lime" : "border-neutral-300"}`} />
                    <input value={newStock} onChange={(e) => setNewStock(e.target.value)} placeholder="Stock (optional)" inputMode="numeric" className={`rounded-xl border px-3 py-2 text-sm ${segment === "gaming" || segment === "clothing" ? "border-black ring-2 ring-lime" : "border-neutral-300"}`} />
                    <div className="rounded-xl border border-dashed border-neutral-300 px-3 py-2">
                      <label className="cursor-pointer text-sm font-bold">
                        + Extra views (clothing: back, side…)
                        <input type="file" accept="image/*" multiple className="hidden"
                          onChange={(e) => { onExtraImageFiles(e.target.files); e.target.value = ""; }} />
                      </label>
                      <p className="text-xs text-neutral-500">
                        {newExtraImages.length
                          ? `${newExtraImages.length} extra view(s) ready — first one shows as BACK.`
                          : "Main image above = FRONT. Add the BACK view here, plus sideways if you like."}
                      </p>
                      {newExtraImages.length > 0 && (
                        <div className="mt-2 flex gap-2">
                          {newExtraImages.map((src, i) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={i} src={src} alt={i === 0 ? "Back view" : `View ${i + 2}`} className="h-14 w-11 rounded-lg object-cover" />
                          ))}
                          <button type="button" onClick={() => setNewExtraImages([])} className="self-center rounded-full bg-neutral-200 px-3 py-1 text-xs font-bold">Clear</button>
                        </div>
                      )}
                    </div>
                    <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Short description" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm sm:col-span-2" />
                  </div>
                  <button onClick={addProduct} className="mt-3 rounded-full bg-black px-5 py-2 text-sm font-bold text-white">
                    Add product
                  </button>
                </div>
              </div>
            )}

            {tab === "ads" && (
              <div>
                <h1 className="text-2xl font-black">Ads</h1>
                <p className="mt-1 text-sm text-neutral-600">
                  Ads show as a slideshow banner at the top of the store, above the hero. Each ad is one slide;
                  tapping it opens the link. With no ads, the store shows no banner at all.
                </p>

                <div className="mt-4 max-w-2xl rounded-2xl bg-white p-5 shadow-sm">
                  <h2 className="text-base font-black">Add an ad</h2>
                  <div className="mt-3 grid gap-3">
                    <input value={newAdTitle} onChange={(e) => setNewAdTitle(e.target.value)} placeholder="Title (optional — just for you, not shown on the store)" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                    <div className="flex flex-col gap-2">
                      {newAdUpload ? (
                        <div className="flex items-center gap-3 rounded-xl border border-neutral-300 px-3 py-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={newAdUpload} alt="Uploaded ad preview" className="h-12 w-12 rounded-lg object-cover" />
                          <p className="flex-1 text-xs font-semibold">Image uploaded — ready to save.</p>
                          <button type="button" onClick={() => setNewAdUpload("")} className="rounded-full bg-neutral-200 px-3 py-1 text-xs font-bold">
                            Remove
                          </button>
                        </div>
                      ) : (
                        <>
                          <label className="cursor-pointer rounded-full bg-black px-4 py-2 text-center text-sm font-bold text-white">
                            {uploadingAd ? "Preparing image…" : "Upload image"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                onNewAdImageFile(e.target.files?.[0]);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          <input value={newAdImage} onChange={(e) => setNewAdImage(e.target.value)} placeholder="Or paste an image URL" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                        </>
                      )}
                    </div>
                    <input value={newAdLink} onChange={(e) => setNewAdLink(e.target.value)} placeholder="Link it opens when tapped (optional, e.g. https://…)" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                  </div>
                  <button onClick={addAd} className="mt-3 rounded-full bg-black px-5 py-2 text-sm font-bold text-white">
                    Add ad
                  </button>
                </div>

                <div className="mt-6">
                  <h2 className="text-base font-black">Your ads ({ads.length})</h2>
                  {ads.length === 0 ? (
                    <p className="mt-2 text-sm text-neutral-500">No ads yet — the store shows no slideshow banner until you add one.</p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {ads.map((a) => (
                        <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={a.image_url} alt={a.title || "Ad"} className="h-16 w-24 shrink-0 rounded-xl object-cover" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold">{a.title || "Untitled ad"}</p>
                            {a.link_url ? (
                              <p className="truncate text-xs text-neutral-500">{a.link_url}</p>
                            ) : (
                              <p className="text-xs text-neutral-500">No link — slide is not clickable</p>
                            )}
                            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${a.hidden ? "bg-neutral-200 text-neutral-600" : "bg-lime/60 text-black"}`}>
                              {a.hidden ? "Hidden" : "Live"}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button onClick={() => toggleAdHidden(a)} className="rounded-full bg-neutral-200 px-3.5 py-2 text-xs font-bold">
                              {a.hidden ? "Show" : "Hide"}
                            </button>
                            <button onClick={() => deleteAd(a)} className="rounded-full bg-red-100 px-3.5 py-2 text-xs font-bold text-red-700">
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "orders" && (
              <div>
                <h1 className="text-2xl font-black">Orders</h1>
                {orders.length === 0 ? (
                  <p className="mt-3 text-sm text-neutral-500">No orders yet.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {orders.map((o) => (
                      <div key={o.id} className="rounded-2xl bg-white p-4 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-bold">{o.id}</p>
                          <span className="text-xs text-neutral-500">{new Date(o.created_at).toLocaleString()}</span>
                        </div>
                        <p className="mt-1 text-sm">
                          {o.customer_name || "—"} • {o.customer_phone || "—"}
                        </p>
                        <ul className="mt-2 space-y-0.5 text-sm">
                          {o.items.map((it, i) => (
                            <li key={i}>
                              {it.name} × {it.qty} — {formatNaira(it.price_kobo * it.qty)}
                            </li>
                          ))}
                        </ul>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="font-black">{formatNaira(o.total_kobo)}</span>
                          <select
                            value={o.status}
                            onChange={(e) => setOrderStatus(o, e.target.value)}
                            className="rounded-full border border-neutral-300 px-3 py-1.5 text-xs font-bold"
                          >
                            {["placed", "confirmed", "delivered", "cancelled"].map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "requests" && (
              <div>
                <h1 className="text-2xl font-black">Custom service requests</h1>
                {requests.length === 0 ? (
                  <p className="mt-3 text-sm text-neutral-500">No requests yet.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {requests.map((r) => (
                      <div key={r.id} className="rounded-2xl bg-white p-4 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-bold">{r.name || "Visitor"} • {r.contact || "—"}</p>
                          <span className="text-xs text-neutral-500">{new Date(r.created_at).toLocaleString()}</span>
                        </div>
                        <p className="mt-2 text-sm">{r.details}</p>
                        <select
                          value={r.status}
                          onChange={(e) => setRequestStatus(r, e.target.value)}
                          className="mt-3 rounded-full border border-neutral-300 px-3 py-1.5 text-xs font-bold"
                        >
                          {["new", "contacted", "done"].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "settings" && (
              <div>
                <h1 className="text-2xl font-black">Store settings</h1>
                <div className="mt-4 max-w-xl rounded-2xl bg-white p-5 shadow-sm">
                  <h2 className="text-base font-black">Sale days</h2>
                  <p className="mt-1 text-sm text-neutral-600">
                    Open every day. Normal prices daily; Friday/discount prices every Friday (Africa/Lagos).
                  </p>
                  <h2 className="mt-6 text-base font-black">Force open / closed</h2>
                  <p className="mt-1 text-sm text-neutral-600">
                    Override the Friday calendar. “Open every day (normal)” removes the override.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => setForceMode("open")} className={`rounded-full px-4 py-2 text-sm font-bold ${force === "open" ? "bg-lime text-black" : "bg-neutral-200"}`}>
                      Force open
                    </button>
                    <button onClick={() => setForceMode("closed")} className={`rounded-full px-4 py-2 text-sm font-bold ${force === "closed" ? "bg-black text-white" : "bg-neutral-200"}`}>
                      Force closed
                    </button>
                    <button onClick={() => setForceMode(null)} className={`rounded-full px-4 py-2 text-sm font-bold ${force === null ? "bg-lime text-black" : "bg-neutral-200"}`}>
                      Open every day (normal)
                    </button>
                  </div>
                  <p className="mt-3 text-sm font-semibold">
                    Current: {force === "open" ? "Forced OPEN" : force === "closed" ? "Forced CLOSED" : "Open every day"}
                  </p>
                  <h2 className="mt-6 text-base font-black">Pay with Lagos Life money</h2>
                  <p className="mt-1 text-sm text-neutral-600">
                    Lagos Life is a game that has money. Turn this on to offer it as a payment option. The price is set per product — in the Products tab, add a Lagos Life price under each product you want it on. A product with no Lagos Life price shows nothing.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setLagosLifeEnabled(true)}
                      className={`rounded-full px-4 py-2 text-sm font-bold ${lagosLifeEnabled ? "bg-lime text-black" : "bg-neutral-200"}`}
                    >
                      On
                    </button>
                    <button
                      onClick={() => setLagosLifeEnabled(false)}
                      className={`rounded-full px-4 py-2 text-sm font-bold ${!lagosLifeEnabled ? "bg-black text-white" : "bg-neutral-200"}`}
                    >
                      Off
                    </button>
                  </div>
                  <button onClick={saveLagosLife} className="mt-3 rounded-full bg-black px-5 py-2 text-sm font-bold text-white">
                    Save Lagos Life payment
                  </button>
                  <p className="mt-3 text-sm font-semibold">
                    Current: {lagosLifeEnabled ? "ON" : "OFF"}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
