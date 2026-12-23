"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { forgetEvent } from "@/lib/storage";
import { CharacterPicker } from "./character-picker";
import { useEvent } from "./event-provider";
import { CloudOffIcon, FlagIcon, GridIcon, PlusIcon, RouteIcon, ShieldIcon, TrophyIcon, WarningIcon } from "./icons";
import { Avatar, Button, cx } from "./ui";

const STATUS_LABEL = { setup: "Getting ready", live: "Live", finished: "Finished" } as const;

function timeLabel(ms: number): string {
  return new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function ConnectionBadge() {
  const { live, syncedAt, snapshot, admin, queue } = useEvent();
  const pending = queue.pending.length;
  if (admin && pending > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-ink">
        <span className="tabular">{pending}</span> pending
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
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted" title="Live connection">
      <span className="relative flex size-2">
        {live === "live" && <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#1baf7a] opacity-60" />}
        <span className={cx("relative inline-flex size-2 rounded-full", live === "connecting" ? "bg-faint" : "bg-[#1baf7a]")} />
      </span>
      {live === "live" ? "Live" : live === "polling" ? "Online" : "Connecting…"}
    </span>
  );
}

function MeBadge() {
  const { snapshot, meId, watching, setWatching } = useEvent();
  if (!snapshot) return null;
  const me = snapshot.players.find((p) => p.id === meId);
  if (!me) {
    if (!watching) return null;
    return (
      <button
        type="button"
        onClick={() => setWatching(false)}
        aria-label="Just watching. Tap to pick your character"
        title="Just watching – tap to pick your character"
        className="-m-1.5 inline-flex size-12 shrink-0 items-center justify-center"
      >
        <span className="inline-flex size-[34px] items-center justify-center rounded-full border border-dashed border-line-strong text-sm font-semibold text-muted">?</span>
      </button>
    );
  }
  const team = snapshot.teams.find((t) => t.id === me.team_id);
  return (
    <span title={`You are ${me.name}`} aria-label={`You are ${me.name}`}>
      <Avatar name={me.name} color={team?.color} size={34} />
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
      className="sticky top-0 z-30 border-b border-line/70 bg-surface/90 backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="mx-auto flex max-w-lg items-center gap-3 px-5 py-2.5">
        <Link
          href="/?home=1"
          aria-label="Home"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink"
        >
          <FlagIcon size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] font-semibold tracking-tight">{event.name}</p>
          <p className="truncate text-xs font-medium text-muted">
            {event.status === "live" && current ? `Hole ${idx + 1}/${bars.length} · ${current.name}` : STATUS_LABEL[event.status]}
          </p>
        </div>
        <ConnectionBadge />
        <MeBadge />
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
    // Admin-only score entry sits in the middle as the main action.
    ...(admin ? [{ href: `${base}/enter`, label: "Enter", icon: PlusIcon, primary: true }] : []),
    { href: `${base}/route`, label: "Route", icon: RouteIcon },
    { href: `${base}/penalties`, label: "Penalties", icon: WarningIcon },
    ...(admin ? [{ href: `${base}/admin`, label: "Admin", icon: ShieldIcon }] : []),
  ];
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-surface/95 backdrop-blur-md"
      style={{ paddingBottom: "var(--safe-bottom)" }}
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = href === base ? pathname === base : pathname.startsWith(href);
          if (primary) {
            return (
              <li key={href} className="flex w-16 shrink-0 justify-center">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  aria-label={label}
                  className={cx(
                    "-mt-4 flex size-14 flex-col items-center justify-center rounded-full shadow-lg ring-4 ring-surface transition-transform active:scale-95",
                    active ? "bg-text text-accent-bright" : "bg-accent text-accent-ink",
                  )}
                >
                  <Icon size={26} />
                </Link>
              </li>
            );
          }
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-16 flex-col items-center justify-center gap-1 whitespace-nowrap text-[10.5px] font-semibold tracking-tight transition-colors",
                  active ? "text-text" : "text-faint active:text-muted",
                )}
              >
                <span className={cx("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-accent-soft text-brand")}>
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

/** A deleted (or mistyped) event: drop what this device remembered about it. */
function ForgetStale({ code }: { code: string }) {
  useEffect(() => forgetEvent(code), [code]);
  return null;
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
  const { state, error, code, refresh, snapshot, meId, watching, claimChecking } = useEvent();

  if (state === "loading") {
    return (
      <main className="flex min-h-dvh items-center justify-center" aria-busy="true">
        <span className="size-3 animate-ping rounded-full bg-accent" />
        <span className="sr-only">Loading…</span>
      </main>
    );
  }
  if (state === "not-found") {
    return (
      <CenterMessage title="Event not found">
        <ForgetStale code={code} />
        <p className="text-muted">
          There is no event with code <span className="tabular font-bold text-text">{code}</span>.
        </p>
        <Link href="/?home=1" className="font-semibold text-brand">
          Back to start
        </Link>
      </CenterMessage>
    );
  }
  if (state === "error" || !snapshot) {
    return (
      <CenterMessage title="No connection">
        <p className="text-muted">{error}</p>
        <Button variant="primary" onClick={refresh}>
          Try again
        </Button>
      </CenterMessage>
    );
  }

  // Everyone picks their character once per device before entering (or chooses to just watch).
  if (!meId && !watching && snapshot.players.length > 0) {
    if (claimChecking) {
      return (
        <main className="flex min-h-dvh items-center justify-center" aria-busy="true">
          <span className="size-3 animate-ping rounded-full bg-accent" />
        </main>
      );
    }
    return <CharacterPicker />;
  }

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
