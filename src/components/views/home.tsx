"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getAdminSessions, getLastEvent, type AdminSession } from "@/lib/storage";
import { useIsClient } from "@/lib/use-is-client";
import { ChevronRightIcon, FlagIcon, ShieldIcon } from "../icons";
import { InstallHint } from "../install-hint";
import { Button, Card } from "../ui";

export function HomeView() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const isClient = useIsClient();
  const sessions = useMemo<AdminSession[]>(() => (isClient ? Object.values(getAdminSessions()) : []), [isClient]);
  const lastEvent = useMemo(() => (isClient ? getLastEvent() : null), [isClient]);
  const stayHere = params.has("home");

  // Opening the app (e.g. from the home screen) goes straight back into the last event.
  useEffect(() => {
    if (lastEvent && !stayHere) router.replace(`/e/${lastEvent}`);
  }, [lastEvent, stayHere, router]);

  const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const adminCodes = new Set(sessions.map((s) => s.joinCode));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-10 pt-[max(4rem,env(safe-area-inset-top))]">
      <div className="mb-10">
        <div className="mb-6 inline-flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink">
          <FlagIcon size={28} />
        </div>
        <h1 className="font-display text-[52px] font-black leading-[0.9] tracking-tight">Pubgolf</h1>
        <p className="mt-4 text-[16px] leading-relaxed text-muted">Weniger Schlucke, besserer Score. Live-Leaderboard für unseren Abend.</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (cleaned.length === 6) router.push(`/e/${cleaned}`);
        }}
        className="space-y-3"
      >
        <label htmlFor="code" className="block text-[13px] font-medium text-muted">
          Beitritts-Code
        </label>
        <input
          id="code"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="ABC234"
          value={cleaned}
          onChange={(e) => setCode(e.target.value)}
          className="tabular min-h-16 w-full rounded-2xl bg-surface px-5 text-center text-[30px] font-black tracking-[0.25em] text-text shadow-[var(--shadow-card)] outline-none placeholder:text-line-strong focus:ring-2 focus:ring-text"
        />
        <Button type="submit" variant="primary" block disabled={cleaned.length !== 6}>
          Los geht’s
        </Button>
      </form>

      {(sessions.length > 0 || (lastEvent && !adminCodes.has(lastEvent))) && (
        <div className="mt-10 space-y-2">
          <p className="text-[13px] font-medium text-muted">Auf diesem Gerät</p>
          <Card className="divide-y divide-line">
            {sessions.map((s) => (
              <Link key={s.eventId} href={`/e/${s.joinCode}`} className="flex min-h-14 items-center gap-3 px-4 active:bg-surface-2">
                <ShieldIcon size={18} />
                <span className="flex-1 truncate font-semibold">{s.name ?? s.joinCode}</span>
                <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold">Admin</span>
                <ChevronRightIcon size={18} className="text-faint" />
              </Link>
            ))}
            {lastEvent && !adminCodes.has(lastEvent) && (
              <Link href={`/e/${lastEvent}`} className="flex min-h-14 items-center gap-3 px-4 active:bg-surface-2">
                <FlagIcon size={18} className="text-muted" />
                <span className="tabular flex-1 font-bold">{lastEvent}</span>
                <span className="text-xs text-muted">Zuletzt</span>
                <ChevronRightIcon size={18} className="text-faint" />
              </Link>
            )}
          </Card>
        </div>
      )}

      <div className="mt-auto space-y-2 pt-12">
        <InstallHint />
        <Link href="/new" className="flex min-h-12 items-center justify-center rounded-full text-[15px] font-semibold text-muted active:text-text">
          Neues Event erstellen
        </Link>
      </div>
    </main>
  );
}
