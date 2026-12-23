"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SECTION_TITLE, adminSection } from "@/lib/admin-sections";
import { forgetEvent } from "@/lib/storage";
import { CharacterPicker } from "./character-picker";
import { useEvent } from "./event-provider";
import { ChevronLeftIcon, CloudOffIcon, EditIcon, GearIcon, GridIcon, PlusIcon, RouteIcon, TrophyIcon, UsersIcon, WarningIcon } from "./icons";
import { Rules } from "./rules";
import { Avatar, Button, Sheet, cx } from "./ui";

function timeLabel(ms: number): string {
  return new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** Silent while everything works; shows unsent entries or a lost connection. */
function ConnectionBadge() {
  const { live, syncedAt, admin, queue } = useEvent();
  const pending = admin ? queue.pending.length : 0;
  const offline = live === "offline" || (pending > 0 && queue.offline);
  if (!offline && pending === 0) return null;
  const label = [offline && "Offline", pending > 0 && `${pending} unsent`, offline && syncedAt && `last update ${timeLabel(syncedAt)}`].filter(Boolean).join(", ");
  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className="tabular inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted"
    >
      {offline ? <CloudOffIcon size={15} /> : <span className="size-2 animate-pulse rounded-full bg-accent" />}
      {pending > 0 ? pending : syncedAt ? timeLabel(syncedAt) : null}
    </span>
  );
}

/** Your avatar; opens what you rarely need: rules, penalties, picking a character, other events. */
function MeButton() {
  const { snapshot, meId, setWatching, code } = useEvent();
  const onTeams = usePathname().endsWith("/teams");
  const [open, setOpen] = useState(false);
  if (!snapshot) return null;
  const me = snapshot.players.find((p) => p.id === meId);
  // Neutral on the Teams page, so your color doesn't give the draw away while the wheel still turns.
  const team = me && !onTeams && snapshot.teams.find((t) => t.id === me.team_id);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={me ? `${me.name}: rules and more` : "Rules and more"}
        className="inline-flex size-12 shrink-0 items-center justify-center"
      >
        {me ? (
          <Avatar name={me.name} color={team ? team.color : null} size={34} />
        ) : (
          <span className="inline-flex size-[34px] items-center justify-center rounded-full bg-surface-2 text-sm font-semibold text-muted">?</span>
        )}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={snapshot.event.name}>
        <Rules />
        <div className="mt-6 space-y-2">
          {!me && snapshot.players.length > 0 && (
            <Button variant="primary" block onClick={() => setWatching(false)}>
              Pick your character
            </Button>
          )}
          <Link
            href={`/e/${code}/penalties`}
            onClick={() => setOpen(false)}
            className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[15px] font-semibold active:bg-line"
          >
            <WarningIcon size={18} /> Penalties
          </Link>
          <Link href="/?home=1" className="flex min-h-12 items-center justify-center rounded-2xl text-[15px] font-medium text-muted active:bg-surface-2">
            Switch event
          </Link>
        </div>
      </Sheet>
    </>
  );
}

const iconLink = "inline-flex size-12 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface-2 active:text-text";

function Header() {
  const { snapshot, admin, code } = useEvent();
  const pathname = usePathname();
  const params = useSearchParams();
  if (!snapshot) return null;
  const base = `/e/${code}`;
  const page = pathname.split("/")[3] ?? "";
  const section = page === "admin" ? adminSection(params.get("s")) : null;
  const titles: Record<string, string> = {
    "": snapshot.event.status === "finished" ? "Awards" : "Pubgolf",
    teams: "Teams",
    scorecard: "Scorecard",
    enter: "Enter scores",
    route: "Route",
    ranking: "Ranking",
    penalties: "Penalties",
    admin: section ? SECTION_TITLE[section] : "Settings",
  };
  // Teams, route and penalties are edited from their own page; "from" leads back there.
  const editor = admin ? ({ teams: "players", route: "bars", penalties: "rules" } as Record<string, string>)[page] : undefined;
  const from = params.get("from");

  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <div className="mx-auto flex h-14 max-w-lg items-center pl-4 pr-2">
        {section && (
          <Link href={from === "teams" || from === "route" || from === "penalties" ? `${base}/${from}` : `${base}/admin`} aria-label="Back" className={cx(iconLink, "-ml-4")}>
            <ChevronLeftIcon size={24} />
          </Link>
        )}
        <h1 className="min-w-0 flex-1 truncate text-[24px] font-bold tracking-tight">{titles[page] ?? "Pubgolf"}</h1>
        <ConnectionBadge />
        {editor && (
          <Link href={`${base}/admin?s=${editor}&from=${page}`} aria-label={`Edit ${titles[page].toLowerCase()}`} className={iconLink}>
            <EditIcon size={21} />
          </Link>
        )}
        {admin && page !== "admin" && (
          <Link href={`${base}/admin`} aria-label="Settings" className={iconLink}>
            <GearIcon />
          </Link>
        )}
        <MeButton />
      </div>
    </header>
  );
}

function BottomNav() {
  const { code, admin, snapshot } = useEvent();
  const pathname = usePathname();
  const base = `/e/${code}`;
  const tabs = [
    { href: `${base}/teams`, label: "Teams", icon: UsersIcon },
    { href: `${base}/scorecard`, label: "Scorecard", icon: GridIcon },
    { href: `${base}/route`, label: "Route", icon: RouteIcon },
    snapshot?.event.status === "finished"
      ? { href: base, label: "Awards", icon: TrophyIcon }
      : { href: `${base}/ranking`, label: "Ranking", icon: TrophyIcon },
  ];
  const tab = ({ href, label, icon: Icon }: (typeof tabs)[number]) => {
    const active = pathname === href;
    return (
      <li key={href} className="min-w-0 flex-1">
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          className={cx("flex h-15 flex-col items-center justify-center gap-1 text-[11px] font-semibold", active ? "text-brand" : "text-muted")}
        >
          <Icon size={24} strokeWidth={active ? 2.25 : 1.75} />
          {label}
        </Link>
      </li>
    );
  };
  const entering = pathname === `${base}/enter`;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface"
      style={{ paddingBottom: "var(--tabbar-pad)" }}
    >
      <ul className="mx-auto flex max-w-lg px-1">
        {tabs.slice(0, 2).map(tab)}
        {admin && (
          <li className="flex min-w-0 flex-1 items-center justify-center">
            <Link
              href={`${base}/enter`}
              aria-label="Enter scores"
              aria-current={entering ? "page" : undefined}
              className={cx("flex size-12 items-center justify-center rounded-2xl text-accent-ink transition-transform active:scale-95", entering ? "bg-text" : "bg-accent")}
            >
              <PlusIcon size={26} strokeWidth={2.25} />
            </Link>
          </li>
        )}
        {tabs.slice(2).map(tab)}
      </ul>
    </nav>
  );
}

/** The moment the event is finished, every phone goes to the awards, whatever page it is on. */
function GoToAwards() {
  const { code, snapshot } = useEvent();
  const router = useRouter();
  const status = snapshot?.event.status;
  const before = useRef(status);
  useEffect(() => {
    if (status === "finished" && before.current && before.current !== "finished") router.replace(`/e/${code}`);
    before.current = status;
  }, [status, code, router]);
  return null;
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
        <p className="tabular font-semibold text-muted">{code}</p>
        <Link href="/?home=1" className="font-semibold text-brand">
          Enter another code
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
      <GoToAwards />
      <Header />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-2" style={{ paddingBottom: "calc(var(--tabbar) + 2rem)" }}>
        {children}
      </main>
      <BottomNav />
    </>
  );
}
