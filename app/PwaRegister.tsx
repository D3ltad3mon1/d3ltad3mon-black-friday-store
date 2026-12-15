"use client";

import { useEffect } from "react";

// Registers the PWA service worker (production only, so local dev stays live).
export default function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js?v=2-20261215", { updateViaCache: "none" })
      .then((reg) => reg.update())
      .catch(() => undefined);
    // When a new service worker takes over, reload once so phones pick up
    // the fresh bundle (new database project) instead of the cached one.
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
  }, []);
  return null;
}
