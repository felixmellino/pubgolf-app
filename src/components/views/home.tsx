"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getAdminSessions, getLastEvent, tokenFromInput, type AdminSession } from "@/lib/storage";
import { useIsClient } from "@/lib/use-is-client";
import { ChevronRightIcon, FlagIcon, ShieldIcon } from "../icons";
import { InstallHint } from "../install-hint";
import { Button, Card, Field, Sheet } from "../ui";

export function HomeView() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const [adminInput, setAdminInput] = useState("");
  const [adminOpen, setAdminOpen] = useState(false);
  const adminToken = tokenFromInput(adminInput);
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
      <div className="mb-8">
        <div className="mb-5 inline-flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink">
          <FlagIcon size={28} />
        </div>
        <h1 className="font-display text-[40px] font-bold leading-none tracking-tight">Pubgolf</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (cleaned.length === 6) router.push(`/e/${cleaned}`);
        }}
        className="space-y-3"
      >
        <input
          aria-label="Join code"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="CODE"
          value={cleaned}
          onChange={(e) => setCode(e.target.value)}
          className="tabular min-h-16 w-full rounded-2xl bg-surface-2 px-5 text-center text-[26px] font-bold tracking-[0.25em] text-text outline-none placeholder:text-faint focus:ring-2 focus:ring-accent"
        />
        <Button type="submit" variant="primary" block disabled={cleaned.length !== 6}>
          Join
        </Button>
      </form>

      {(sessions.length > 0 || (lastEvent && !adminCodes.has(lastEvent))) && (
        <div className="mt-8">
          <Card className="divide-y divide-line overflow-hidden">
            {sessions.map((s) => (
              <Link key={s.eventId} href={`/e/${s.joinCode}`} className="flex min-h-14 items-center gap-3 px-4 active:bg-line">
                <ShieldIcon size={18} />
                <span className="flex-1 truncate font-semibold">{s.name ?? s.joinCode}</span>
                <span className="sr-only">Admin</span>
                <ChevronRightIcon size={18} className="text-faint" />
              </Link>
            ))}
            {lastEvent && !adminCodes.has(lastEvent) && (
              <Link href={`/e/${lastEvent}`} className="flex min-h-14 items-center gap-3 px-4 active:bg-line">
                <FlagIcon size={18} className="text-muted" />
                <span className="tabular flex-1 font-bold">{lastEvent}</span>
                <ChevronRightIcon size={18} className="text-faint" />
              </Link>
            )}
          </Card>
        </div>
      )}

      <div className="mt-auto space-y-2 pt-12">
        <InstallHint />
        <div className="grid grid-cols-2 gap-2">
          <Link href="/new" className="flex min-h-12 items-center justify-center rounded-2xl text-[15px] font-semibold text-muted active:bg-surface-2">
            New event
          </Link>
          <Button variant="ghost" className="font-semibold" onClick={() => setAdminOpen(true)}>
            I’m the admin
          </Button>
        </div>
      </div>

      <Sheet open={adminOpen} onClose={() => setAdminOpen(false)} title="Admin link">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (adminToken) router.push(`/admin?token=${encodeURIComponent(adminToken)}`);
          }}
        >
          <Field
            label="Paste your link"
            value={adminInput}
            onChange={(e) => setAdminInput(e.target.value)}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <Button type="submit" variant="primary" block disabled={!adminToken}>
            Open
          </Button>
        </form>
      </Sheet>
    </main>
  );
}
