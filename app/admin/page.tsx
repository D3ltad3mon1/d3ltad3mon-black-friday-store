"use client";

import { useCallback, useEffect, useState } from "react";
import type { Order, Product, ServiceRequest } from "@/lib/supabase";
import { formatNaira } from "@/lib/store";

type Tab = "overview" | "products" | "orders" | "requests" | "settings";

function nairaToKobo(naira: string): number | null {
  const n = Number(String(naira).replace(/[^0-9.]/g, ""));
  if (!naira.trim() || Number.isNaN(n)) return null;
  return Math.round(n * 100);
}

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [force, setForce] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [normalDrafts, setNormalDrafts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Design");
  const [newPrice, setNewPrice] = useState("");
  const [newImage, setNewImage] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pr, or, rq, st] = await Promise.all([
        fetch("/api/admin/products").then((r) => r.json()),
        fetch("/api/orders").then((r) => r.json()),
        fetch("/api/requests").then((r) => r.json()),
        fetch("/api/settings").then((r) => r.json()),
      ]);
      if (pr.products) {
        setProducts(pr.products);
        const pd: Record<string, string> = {};
        const nd: Record<string, string> = {};
        for (const p of pr.products as Product[]) {
          pd[p.id] = p.price_kobo === null ? "" : String(Math.round(p.price_kobo / 100));
          nd[p.id] = p.normal_price_kobo === null ? "" : String(Math.round(p.normal_price_kobo / 100));
        }
        setPriceDrafts(pd);
        setNormalDrafts(nd);
      }
      if (or.orders) setOrders(or.orders);
      if (rq.requests) setRequests(rq.requests);
      const mode = (st.settings?.force as { mode?: string } | undefined)?.mode ?? null;
      setForce(mode);
    } catch {
      setMsg("Could not load the admin data. Check your connection and refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function savePrice(p: Product) {
    const price_kobo = nairaToKobo(priceDrafts[p.id] ?? "");
    const normal_price_kobo = nairaToKobo(normalDrafts[p.id] ?? "");
    const r = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: p.id, price_kobo, normal_price_kobo }),
    });
    const j = await r.json();
    if (!r.ok) {
      setMsg(j.error || "Could not save the price.");
      return;
    }
    setMsg(`Price saved for ${p.name}.`);
    loadAll();
  }

  async function toggleHidden(p: Product) {
    await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: p.id, hidden: !p.hidden }),
    });
    loadAll();
  }

  async function deleteProduct(p: Product) {
    if (!window.confirm(`Delete ${p.name}? This cannot be undone.`)) return;
    await fetch(`/api/admin/products?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    setMsg(`${p.name} deleted.`);
    loadAll();
  }

  async function addProduct() {
    if (!newName.trim()) {
      setMsg("Give the new product a name.");
      return;
    }
    const r = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        category: newCategory,
        price_kobo: nairaToKobo(newPrice),
        image_url: newImage.trim(),
        description: newDesc.trim(),
      }),
    });
    const j = await r.json();
    if (!r.ok) {
      setMsg(j.error || "Could not add the product.");
      return;
    }
    setMsg(`${newName.trim()} added.`);
    setNewName("");
    setNewPrice("");
    setNewImage("");
    setNewDesc("");
    loadAll();
  }

  async function setOrderStatus(o: Order, status: string) {
    await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: o.id, status }),
    });
    loadAll();
  }

  async function setRequestStatus(rq: ServiceRequest, status: string) {
    await fetch("/api/admin/requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rq.id, status }),
    });
    loadAll();
  }

  async function setForceMode(mode: string | null) {
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "force", value: { mode } }),
    });
    setForce(mode);
    setMsg(mode === "open" ? "Store forced OPEN." : mode === "closed" ? "Store forced CLOSED." : "Force cleared — the store now follows the Friday calendar.");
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
    { id: "orders", label: "Orders" },
    { id: "requests", label: "Requests" },
    { id: "settings", label: "Store settings" },
  ];

  return (
    <div className="flex min-h-screen bg-neutral-100 text-neutral-900">
      {/* Sidebar */}
      <aside className="w-56 shrink-0 bg-neutral-900 p-4 text-white sm:w-64">
        <div className="px-2 py-3">
          <span className="bg-lime px-2 py-1 text-sm font-black text-black">D3LTAD3MON</span>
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
        <p className="mt-6 px-2 text-[11px] leading-relaxed text-neutral-500">
          This admin is a separate site from the shop. Customers never see it.
        </p>
      </aside>

      {/* Main */}
      <main className="min-w-0 flex-1 p-4 sm:p-6">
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
                    The store opens only on Fridays in December (Dec 4, 11, 18, 25). Use force to override.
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
                      Follow Friday calendar
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === "products" && (
              <div>
                <h1 className="text-2xl font-black">Products</h1>
                <p className="mt-1 text-sm text-neutral-600">
                  Set prices in Naira. A product with no price shows “Price drops Friday” and cannot be ordered.
                </p>
                <div className="mt-4 overflow-x-auto rounded-2xl bg-white shadow-sm">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-neutral-200 text-xs uppercase tracking-wider text-neutral-500">
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Price (₦)</th>
                        <th className="px-4 py-3">Normal price (₦)</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.map((p) => (
                        <tr key={p.id} className="border-b border-neutral-100 align-top">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={p.image_url} alt={p.name} className="h-12 w-12 rounded-lg object-cover" />
                              <div>
                                <p className="font-bold">{p.name}</p>
                                <p className="max-w-[220px] truncate text-xs text-neutral-500">{p.description}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">{p.category}</td>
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
                            <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${p.hidden ? "bg-neutral-200 text-neutral-600" : "bg-lime/60 text-black"}`}>
                              {p.hidden ? "Hidden" : "Live"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button onClick={() => savePrice(p)} className="rounded-full bg-black px-3 py-1.5 text-xs font-bold text-white">
                                Save price
                              </button>
                              <button onClick={() => toggleHidden(p)} className="rounded-full bg-neutral-200 px-3 py-1.5 text-xs font-bold">
                                {p.hidden ? "Show" : "Hide"}
                              </button>
                              <button onClick={() => deleteProduct(p)} className="rounded-full bg-red-100 px-3 py-1.5 text-xs font-bold text-red-700">
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
                  <h2 className="text-base font-black">Add a product</h2>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Product name" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                    <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="rounded-xl border border-neutral-300 px-3 py-2 text-sm">
                      {["Design", "Calls", "AI Tools", "Digital Tools", "Websites", "General"].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="Price in Naira (leave empty = not set)" inputMode="numeric" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                    <input value={newImage} onChange={(e) => setNewImage(e.target.value)} placeholder="Image URL (e.g. /images/….jpg)" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
                    <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Short description" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm sm:col-span-2" />
                  </div>
                  <button onClick={addProduct} className="mt-3 rounded-full bg-black px-5 py-2 text-sm font-bold text-white">
                    Add product
                  </button>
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
                    The store opens only on Fridays in December 2026: Dec 4, 11, 18, 25 (Africa/Lagos).
                  </p>
                  <h2 className="mt-6 text-base font-black">Force open / closed</h2>
                  <p className="mt-1 text-sm text-neutral-600">
                    Override the Friday calendar. “Follow Friday calendar” removes the override.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => setForceMode("open")} className={`rounded-full px-4 py-2 text-sm font-bold ${force === "open" ? "bg-lime text-black" : "bg-neutral-200"}`}>
                      Force open
                    </button>
                    <button onClick={() => setForceMode("closed")} className={`rounded-full px-4 py-2 text-sm font-bold ${force === "closed" ? "bg-black text-white" : "bg-neutral-200"}`}>
                      Force closed
                    </button>
                    <button onClick={() => setForceMode(null)} className={`rounded-full px-4 py-2 text-sm font-bold ${force === null ? "bg-lime text-black" : "bg-neutral-200"}`}>
                      Follow Friday calendar
                    </button>
                  </div>
                  <p className="mt-3 text-sm font-semibold">
                    Current: {force === "open" ? "Forced OPEN" : force === "closed" ? "Forced CLOSED" : "Following the Friday calendar"}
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
