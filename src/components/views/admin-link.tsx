"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useIsClient } from "@/lib/use-is-client";
import { resolveAdminToken } from "@/lib/admin-api";
import { getAdminSessions, saveAdminSession, type AdminSession } from "@/lib/storage";
import { ChevronRightIcon, ShieldIcon } from "../icons";
import { Card } from "../ui";

/** Handles /admin?token=… : verifies the token, stores it on this device, and opens the event. */
export function AdminLinkView() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const isClient = useIsClient();
  const hasToken = params.has("token");
  // Without a token in the URL, offer the events this device is already admin of.
  const sessions = useMemo<AdminSession[] | null>(
    () => (isClient && !hasToken ? Object.values(getAdminSessions()) : null),
    [isClient, hasToken],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = params.get("token");

    if (!token) {
      const all = Object.values(getAdminSessions());
      if (all.length === 1) router.replace(`/e/${all[0].joinCode}/admin`);
      return;
    }

    // Remove the secret from the address bar/history right away.
    window.history.replaceState(null, "", "/admin");
    resolveAdminToken(token)
      .then((res) => {
        saveAdminSession({ eventId: res.eventId, joinCode: res.joinCode, token, name: res.name });
        router.replace(`/e/${res.joinCode}/admin`);
      })
      .catch((err: Error) => setError(err.message));
  }, [params, router]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-5 px-6 text-center">
      <ShieldIcon size={32} className="mx-auto text-accent" />
      {error ? (
        <>
          <h1 className="font-display text-2xl font-semibold">Link ungültig</h1>
          <p className="text-muted">{error}. Prüfe, ob du den vollständigen Admin-Link geöffnet hast.</p>
          <Link href="/" className="text-accent">
            Zur Startseite
          </Link>
        </>
      ) : sessions ? (
        sessions.length === 0 ? (
          <>
            <h1 className="font-display text-2xl font-semibold">Kein Admin-Zugang</h1>
            <p className="text-muted">Öffne den Admin-Link, den du beim Erstellen des Events gespeichert hast.</p>
            <Link href="/" className="text-accent">
              Zur Startseite
            </Link>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-semibold">Deine Events</h1>
            <Card className="divide-y divide-line text-left">
              {sessions.map((s) => (
                <Link key={s.eventId} href={`/e/${s.joinCode}/admin`} className="flex min-h-14 items-center gap-3 px-4">
                  <span className="flex-1 truncate">{s.name ?? s.joinCode}</span>
                  <ChevronRightIcon size={18} className="text-faint" />
                </Link>
              ))}
            </Card>
          </>
        )
      ) : (
        <p className="text-muted">Admin-Zugang wird geprüft…</p>
      )}
    </main>
  );
}
