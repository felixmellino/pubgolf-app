"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useIsClient } from "@/lib/use-is-client";
import { getAdminSessions, getLastEvent, type AdminSession } from "@/lib/storage";
import { InstallHint } from "../install-hint";
import { ChevronRightIcon, FlagIcon, ShieldIcon } from "../icons";
import { Button, Card } from "../ui";

export function HomeView() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const isClient = useIsClient();
  const sessions = useMemo<AdminSession[]>(() => (isClient ? Object.values(getAdminSessions()) : []), [isClient]);
  const lastEvent = useMemo(() => (isClient ? getLastEvent() : null), [isClient]);

  const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const adminCodes = new Set(sessions.map((s) => s.joinCode));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-10 pt-[max(4rem,env(safe-area-inset-top))]">
      <div className="mb-12">
        <div className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-surface text-accent">
          <FlagIcon size={24} />
        </div>
        <h1 className="font-display text-[44px] font-semibold leading-none tracking-tight">Pubgolf</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Live-Leaderboard, Route und Regeln für unseren Abend. Weniger Schlucke, besserer Score.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (cleaned.length === 6) router.push(`/join/${cleaned}`);
        }}
        className="space-y-3"
      >
        <label htmlFor="code" className="block text-[13px] text-muted">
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
          className="tabular min-h-16 w-full rounded-2xl border border-line bg-surface px-5 text-center text-[28px] tracking-[0.3em] text-text placeholder:text-faint outline-none focus:border-accent/60"
        />
        <Button type="submit" variant="primary" block disabled={cleaned.length !== 6}>
          Beitreten
        </Button>
      </form>

      {(sessions.length > 0 || (lastEvent && !adminCodes.has(lastEvent))) && (
        <div className="mt-10 space-y-2">
          <p className="text-[13px] text-muted">Auf diesem Gerät</p>
          <Card className="divide-y divide-line">
            {sessions.map((s) => (
              <Link key={s.eventId} href={`/e/${s.joinCode}`} className="flex min-h-14 items-center gap-3 px-4 active:bg-surface-2">
                <ShieldIcon size={18} className="text-accent" />
                <span className="flex-1 truncate">{s.name ?? s.joinCode}</span>
                <span className="text-xs text-muted">Admin</span>
                <ChevronRightIcon size={18} className="text-faint" />
              </Link>
            ))}
            {lastEvent && !adminCodes.has(lastEvent) && (
              <Link href={`/e/${lastEvent}`} className="flex min-h-14 items-center gap-3 px-4 active:bg-surface-2">
                <FlagIcon size={18} className="text-muted" />
                <span className="tabular flex-1">{lastEvent}</span>
                <span className="text-xs text-muted">Zuletzt</span>
                <ChevronRightIcon size={18} className="text-faint" />
              </Link>
            )}
          </Card>
        </div>
      )}

      <div className="mt-auto space-y-2 pt-12">
        <InstallHint />
        <Link
          href="/new"
          className="flex min-h-12 items-center justify-center rounded-xl text-[15px] text-muted active:text-text"
        >
          Neues Event erstellen
        </Link>
      </div>
    </main>
  );
}
