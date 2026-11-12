"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useEvent } from "./event-provider";
import { CloudOffIcon, GridIcon, InfoIcon, RouteIcon, ShieldIcon, TrophyIcon } from "./icons";
import { Button, cx } from "./ui";

const STATUS_LABEL = { setup: "Vorbereitung", live: "Läuft", finished: "Beendet" } as const;

function timeLabel(ms: number): string {
  return new Date(ms).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

function ConnectionBadge() {
  const { live, syncedAt, snapshot, admin, queue } = useEvent();
  const pending = queue.pending.length;
  if (admin && pending > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 px-2.5 py-1 text-xs text-accent">
        <span className="tabular">{pending}</span> ausstehend
      </span>
    );
  }
  if (snapshot?.event.status === "finished") return null;
  if (live === "offline") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-muted">
        <CloudOffIcon size={14} />
        Offline{syncedAt ? ` · Stand ${timeLabel(syncedAt)}` : ""}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-muted" title="Live verbunden">
      <span className={cx("relative inline-flex size-1.5 rounded-full bg-text", live === "live" && "animate-pulse")} />
      {live === "live" ? "Live" : live === "polling" ? "Online" : "Verbinde…"}
    </span>
  );
}

function Header() {
  const { snapshot } = useEvent();
  if (!snapshot) return null;
  const { event, bars } = snapshot;
  const current = bars.find((b) => b.id === event.current_bar_id);
  const idx = current ? bars.indexOf(current) : -1;
  return (
    <header
      className="sticky top-0 z-30 border-b border-line/60 bg-bg/85 backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-5 py-3">
        <div className="min-w-0">
          <p className="truncate font-display text-[15px] font-semibold">{event.name}</p>
          <p className="truncate text-xs text-muted">
            {event.status === "live" && current
              ? `Loch ${idx + 1}/${bars.length} · ${current.name}`
              : STATUS_LABEL[event.status]}
          </p>
        </div>
        <ConnectionBadge />
      </div>
    </header>
  );
}

function BottomNav() {
  const { code, admin } = useEvent();
  const pathname = usePathname();
  const base = `/e/${code}`;
  const items = [
    { href: base, label: "Leaderboard", icon: TrophyIcon },
    { href: `${base}/scorecard`, label: "Scorecard", icon: GridIcon },
    { href: `${base}/route`, label: "Route", icon: RouteIcon },
    { href: `${base}/info`, label: "Info", icon: InfoIcon },
    ...(admin ? [{ href: `${base}/admin`, label: "Admin", icon: ShieldIcon }] : []),
  ];
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-bg/90 backdrop-blur-md"
      style={{ paddingBottom: "var(--safe-bottom)" }}
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === base ? pathname === base : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] transition-colors",
                  active ? "text-accent" : "text-muted active:text-text",
                )}
              >
                <Icon size={22} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function CenterMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-2xl font-semibold">{title}</h1>
      {children}
    </main>
  );
}

export function EventShell({ children }: { children: ReactNode }) {
  const { state, error, code, refresh } = useEvent();

  if (state === "loading") {
    return (
      <main className="flex min-h-dvh items-center justify-center" aria-busy="true">
        <span className="size-2 animate-pulse rounded-full bg-accent" />
        <span className="sr-only">Lädt…</span>
      </main>
    );
  }
  if (state === "not-found") {
    return (
      <CenterMessage title="Event nicht gefunden">
        <p className="text-muted">
          Zum Code <span className="tabular text-text">{code}</span> gibt es kein Event.
        </p>
        <Link href="/" className="text-accent underline-offset-4 hover:underline">
          Zur Startseite
        </Link>
      </CenterMessage>
    );
  }
  if (state === "error") {
    return (
      <CenterMessage title="Keine Verbindung">
        <p className="text-muted">{error}</p>
        <Button variant="primary" onClick={refresh}>
          Erneut versuchen
        </Button>
      </CenterMessage>
    );
  }

  return (
    <>
      <Header />
      <main
        className="mx-auto w-full max-w-lg flex-1 px-5 pt-6"
        style={{ paddingBottom: "calc(6rem + var(--safe-bottom))" }}
      >
        {children}
      </main>
      <BottomNav />
    </>
  );
}
