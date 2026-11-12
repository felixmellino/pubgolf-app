"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CharacterPicker } from "./character-picker";
import { useEvent } from "./event-provider";
import { CloudOffIcon, FlagIcon, GridIcon, RouteIcon, ShieldIcon, TrophyIcon, WarningIcon } from "./icons";
import { Avatar, Button, Sheet, cx } from "./ui";

const STATUS_LABEL = { setup: "Vorbereitung", live: "Läuft", finished: "Beendet" } as const;

function timeLabel(ms: number): string {
  return new Date(ms).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

function ConnectionBadge() {
  const { live, syncedAt, snapshot, admin, queue } = useEvent();
  const pending = queue.pending.length;
  if (admin && pending > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-ink">
        <span className="tabular">{pending}</span> ausstehend
      </span>
    );
  }
  if (snapshot?.event.status === "finished") return null;
  if (live === "offline") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted">
        <CloudOffIcon size={14} />
        Offline{syncedAt ? ` · ${timeLabel(syncedAt)}` : ""}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted" title="Live verbunden">
      <span className="relative flex size-2">
        {live === "live" && <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#1baf7a] opacity-60" />}
        <span className={cx("relative inline-flex size-2 rounded-full", live === "connecting" ? "bg-faint" : "bg-[#1baf7a]")} />
      </span>
      {live === "live" ? "Live" : live === "polling" ? "Online" : "Verbinde…"}
    </span>
  );
}

function MeButton() {
  const { snapshot, meId } = useEvent();
  const [open, setOpen] = useState(false);
  if (!snapshot) return null;
  const me = snapshot.players.find((p) => p.id === meId);
  if (!me) return null;
  const team = snapshot.teams.find((t) => t.id === me.team_id);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Du bist ${me.name}. Charakter wechseln`} className="rounded-full">
        <Avatar name={me.name} color={team?.color} size={34} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Charakter wechseln">
        <div className="-mx-5 max-h-[70dvh] overflow-y-auto">
          <CharacterPicker compact onDone={() => setOpen(false)} />
        </div>
      </Sheet>
    </>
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
      className="sticky top-0 z-30 border-b border-line/70 bg-surface/90 backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="mx-auto flex max-w-lg items-center gap-3 px-5 py-2.5">
        <Link
          href="/?home=1"
          aria-label="Startseite"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink"
        >
          <FlagIcon size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[16px] font-extrabold tracking-tight">{event.name}</p>
          <p className="truncate text-xs font-medium text-muted">
            {event.status === "live" && current ? `Loch ${idx + 1}/${bars.length} · ${current.name}` : STATUS_LABEL[event.status]}
          </p>
        </div>
        <ConnectionBadge />
        <MeButton />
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
    { href: `${base}/strafen`, label: "Strafen", icon: WarningIcon },
    ...(admin ? [{ href: `${base}/admin`, label: "Admin", icon: ShieldIcon }] : []),
  ];
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-surface/95 backdrop-blur-md"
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
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors",
                  active ? "text-text" : "text-faint active:text-muted",
                )}
              >
                <span className={cx("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-accent")}>
                  <Icon size={21} />
                </span>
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
      <h1 className="font-display text-2xl font-extrabold">{title}</h1>
      {children}
    </main>
  );
}

export function EventShell({ children }: { children: ReactNode }) {
  const { state, error, code, refresh, snapshot, meId } = useEvent();

  if (state === "loading") {
    return (
      <main className="flex min-h-dvh items-center justify-center" aria-busy="true">
        <span className="size-3 animate-ping rounded-full bg-accent" />
        <span className="sr-only">Lädt…</span>
      </main>
    );
  }
  if (state === "not-found") {
    return (
      <CenterMessage title="Event nicht gefunden">
        <p className="text-muted">
          Zum Code <span className="tabular font-bold text-text">{code}</span> gibt es kein Event.
        </p>
        <Link href="/?home=1" className="font-semibold text-brand">
          Zur Startseite
        </Link>
      </CenterMessage>
    );
  }
  if (state === "error" || !snapshot) {
    return (
      <CenterMessage title="Keine Verbindung">
        <p className="text-muted">{error}</p>
        <Button variant="primary" onClick={refresh}>
          Erneut versuchen
        </Button>
      </CenterMessage>
    );
  }

  // Everyone picks their character once per device before entering.
  if (!meId && snapshot.players.length > 0) return <CharacterPicker />;

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-lg flex-1 px-5 pt-6" style={{ paddingBottom: "calc(6rem + var(--safe-bottom))" }}>
        {children}
      </main>
      <BottomNav />
    </>
  );
}
