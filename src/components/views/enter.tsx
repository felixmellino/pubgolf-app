"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatStrokesDelta } from "@/lib/format";
import { missingByBar } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import type { PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { GivePenalty } from "../give-penalty";
import { FinishEventSheet } from "../finish-event-sheet";
import { BarSheet } from "../admin/bars-section";
import { ChevronRightIcon, DotsIcon, PlusIcon } from "../icons";
import { NoAdmin } from "../no-admin";
import { PenaltySheet, type Target } from "../penalty-sheet";
import { Avatar, Button, Empty, IconButton, List, Sheet, Stepper, cx } from "../ui";

// ---------------------------------------------------------------------------
// Score entry: one bar at a time, big steppers per player
// ---------------------------------------------------------------------------

function ScoreInput() {
  const snap = useSnapshot();
  const { submit, code } = useEvent();
  const { bars, players, teams, scores, penaltyLog, event } = snap;
  const [selectedId, setSelectedId] = useState<string | null>(useSearchParams().get("bar"));
  const [target, setTarget] = useState<Target | null>(null);
  const [confirmNext, setConfirmNext] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [adding, setAdding] = useState(false);

  const bar = bars.find((b) => b.id === selectedId) ?? bars.find((b) => b.id === event.current_bar_id) ?? (event.current_bar_id ? bars.at(-1) : bars[0]) ?? null;
  const chipsRef = useRef<HTMLDivElement>(null);
  const positioned = useRef(false);
  const barId = bar?.id;
  useEffect(() => {
    const row = chipsRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !chip) return;
    const left = row.scrollLeft + chip.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - chip.offsetWidth) / 2;
    // Jump on open (a smooth scroll gets cancelled while the page settles), glide afterwards.
    row.scrollTo({ left, behavior: positioned.current ? "smooth" : "instant" });
    positioned.current = true;
  }, [barId]);

  if (!bar) {
    return (
      <Empty>
        <Button variant="primary" onClick={() => setAdding(true)}>
          <PlusIcon size={18} /> Add bar
        </Button>
        {adding && <BarSheet bar="new" onClose={() => setAdding(false)} />}
      </Empty>
    );
  }
  if (players.length === 0) {
    return (
      <Empty>
        <Link href={`/e/${code}/admin?s=players`} className="font-semibold text-brand">
          Add players
        </Link>
      </Empty>
    );
  }

  const idx = bars.indexOf(bar);
  const next = bars[idx + 1] ?? null;
  const missing = missingByBar(snap)[idx].missing;
  const strokesOf = (playerId: string) => scores.find((s) => s.bar_id === bar.id && s.player_id === playerId)?.strokes ?? null;
  const groups: { team: TeamRow | null; members: PlayerRow[] }[] = [
    ...teams.map((t) => ({ team: t, members: players.filter((p) => p.team_id === t.id) })),
    { team: null, members: players.filter((p) => !p.team_id || !teams.some((t) => t.id === p.team_id)) },
  ].filter((g) => g.members.length > 0);

  const netOf = (key: "player_id" | "team_id", id: string) =>
    penaltyLog.filter((x) => x[key] === id && x.bar_id === bar.id).reduce((s, x) => s + x.strokes, 0);

  function goTo(id: string) {
    submit({ action: "setCurrentBar", barId: id });
    setSelectedId(id);
    setConfirmNext(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div>
      <div className="-mx-4 mb-3 flex items-center gap-2 pr-4">
      <div ref={chipsRef} className="flex min-w-0 flex-1 gap-2 overflow-x-auto pl-4 no-scrollbar" role="tablist" aria-label="Choose bar">
        {bars.map((b, i) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            aria-selected={b.id === bar.id}
            onClick={() => setSelectedId(b.id)}
            className={cx(
              "flex min-h-12 shrink-0 items-center gap-2 rounded-2xl px-4 text-[15px] font-semibold transition-colors",
              b.id === bar.id ? "bg-accent text-accent-ink" : "bg-surface-2 text-text",
            )}
          >
            <span className="tabular opacity-60">{i + 1}</span>
            <span className="max-w-36 truncate">{b.name}</span>
            {b.id === event.current_bar_id && b.id !== bar.id && <span className="size-2 rounded-full bg-accent" aria-label="current" />}
          </button>
        ))}
      </div>
        {/* Outside the scrolling row, so it is always in reach: the route is decided on the way. */}
        <IconButton label="Add bar" onClick={() => setAdding(true)} className="bg-accent-soft text-brand!">
          <PlusIcon size={22} />
        </IconButton>
      </div>

      <GivePenalty bar={bar} />

      {bar.drink && <p className="mb-4 text-[15px] text-muted">{bar.drink}</p>}

      {groups.map(({ team, members }) => {
        const teamNet = team ? netOf("team_id", team.id) : 0;
        return (
        <section key={team?.id ?? "none"} className="mb-5">
          <div className="flex min-h-12 items-center justify-between">
            <p>
              <span
                className="mr-2 inline-block size-2.5 rounded-full align-middle"
                style={{ background: team ? teamHex(team.color) : "var(--color-faint)" }}
              />
              <span className="text-[15px] font-semibold">{team?.name ?? "No team"}</span>
              {teamNet !== 0 && <span className={cx("tabular ml-2 text-xs font-semibold", teamNet < 0 ? "text-brand" : "text-danger")}>{formatStrokesDelta(teamNet)}</span>}
            </p>
            {team && (
              <IconButton label={`${team.name}: team penalty`} onClick={() => setTarget({ kind: "team", team })} className="-mr-3">
                <DotsIcon size={20} />
              </IconButton>
            )}
          </div>
          <List>
            {members.map((p) => {
              const value = strokesOf(p.id);
              const net = netOf("player_id", p.id);
              return (
                <div key={p.id} className="flex items-center gap-2 py-1.5 pl-4 pr-3">
                  <button
                    type="button"
                    onClick={() => setTarget({ kind: "player", player: p })}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left"
                    aria-label={`${p.name}: penalties and not playing`}
                  >
                    <Avatar name={p.name} color={team?.color} size={36} />
                    <span className="min-w-0">
                      <span className="block truncate text-[17px] font-medium">{p.name}</span>
                      {net !== 0 && <span className={cx("tabular block text-xs font-semibold", net < 0 ? "text-brand" : "text-danger")}>{formatStrokesDelta(net)}</span>}
                    </span>
                    <DotsIcon size={18} className="shrink-0 text-faint" />
                  </button>
                  <Stepper
                    label={`Sips ${p.name}`}
                    value={value}
                    onChange={(v) => submit({ action: "setScore", barId: bar.id, playerId: p.id, strokes: v })}
                  />
                </div>
              );
            })}
          </List>
        </section>
        );
      })}

      {next && (
        <Button
          variant="primary"
          block
          onClick={() => (missing.length > 0 ? setConfirmNext(true) : goTo(next.id))}
        >
          {next.name} <ChevronRightIcon size={18} />
        </Button>
      )}

      {!next && (
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirmEnd(true)}>Finish event</Button>
          <Button variant="primary" onClick={() => setAdding(true)}>
            <PlusIcon size={18} /> Next bar
          </Button>
        </div>
      )}
      <FinishEventSheet open={confirmEnd} onClose={() => setConfirmEnd(false)} />

      <Sheet open={confirmNext} onClose={() => setConfirmNext(false)} title="Scores missing">
        <p className="text-[17px] font-semibold">{missing.map((p) => p.name).join(", ")}</p>
        <p className="mt-1 text-sm text-muted">{bar.name} won’t count until they have a score or skip it.</p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button onClick={() => next && goTo(next.id)}>Move on</Button>
          <Button variant="primary" onClick={() => setConfirmNext(false)}>
            Add scores
          </Button>
        </div>
      </Sheet>

      {adding && (
        <BarSheet
          bar="new"
          onClose={() => setAdding(false)}
          // Same as "next": move on right away, unless scores are still missing here.
          onAdded={(added) => !next && missing.length === 0 && goTo(added.id)}
        />
      )}
      {target && <PenaltySheet entry target={target} bar={bar} onClose={() => setTarget(null)} />}
    </div>
  );
}

export function EnterView() {
  const { admin, snapshot, code } = useEvent();
  const finished = snapshot?.event.status === "finished";

  if (!admin) return <NoAdmin code={code} />;
  if (finished) {
    return (
      <Empty>
        <Link href={`/e/${code}/admin`} className="font-semibold text-brand">
          Reopen the event to edit scores
        </Link>
      </Empty>
    );
  }
  return <ScoreInput />;
}
