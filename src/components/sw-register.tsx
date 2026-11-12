"use client";

import { useEffect } from "react";

/** Registers the service worker in production builds (installability + offline shell). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Not fatal: the app works without offline support.
    });
  }, []);
  return null;
}
