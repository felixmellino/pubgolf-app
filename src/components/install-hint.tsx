"use client";

import { useEffect, useState } from "react";
import { useIsClient } from "@/lib/use-is-client";
import { ShareIcon } from "./icons";
import { Button } from "./ui";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** "Install app" button (Chrome/Android) or an Add-to-Home-Screen hint (iOS Safari). */
export function InstallHint() {
  const isClient = useIsClient();
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!isClient || installed || isStandalone()) return null;

  if (prompt) {
    return (
      <Button
        block
        onClick={async () => {
          await prompt.prompt();
          const choice = await prompt.userChoice;
          if (choice.outcome === "accepted") setInstalled(true);
          setPrompt(null);
        }}
      >
        Install as app
      </Button>
    );
  }

  if (isIos()) {
    return (
      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
        Install: <ShareIcon size={14} /> Share → “Add to Home Screen”
      </p>
    );
  }
  return null;
}
