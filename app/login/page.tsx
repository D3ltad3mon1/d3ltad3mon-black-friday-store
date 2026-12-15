"use client";
import { useEffect } from "react";
// The login experience lives in the storefront app; /login lands there.
export default function LoginRedirect() {
  useEffect(() => {
    window.location.replace("/?login=1");
  }, []);
  return (
    <main className="flex min-h-screen items-center justify-center bg-white text-black dark:bg-neutral-950 dark:text-white">
      <p className="text-sm font-bold">Taking you to D3LTASTORE sign-in…</p>
    </main>
  );
}
