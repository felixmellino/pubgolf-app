"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatStrokesDelta, newId, timeOf } from "@/lib/format";
import { NOT_PLAYING, missingByBar } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import type { BarRow, PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { FinishEventSheet } from "../finish-event-sheet";
import { ChevronRightIcon, CloseIcon, PlusIcon } from "../icons";
import { Avatar, Button, Card, Empty, Field, IconButton, PageTitle, Sheet, Stepper, cx, useToast } from "../ui";

// ---------------------------------------------------------------------------
// "Not playing": skip a bar or sit out the rest of the night
// ---------------------------------------------------------------------------

function NotPlaying({ player, bar }: { player: PlayerRow; bar: BarRow }) {
  const { bars, scores } = useSnapshot();
  const { submit } = useEvent();
  const toast = useToast();
  const scoreAt = (barId: string) => scores.find((s) => s.bar_id === barId && s.player_id === player.id)?.strokes ?? null;
  const set = (barId: string, strokes: number | null) => submit({ action: "setScore", barId, playerId: player.id, strokes });
  const fromHere = bars.slice(bars.indexOf(bar));
  const isOut = scoreAt(bar.id) === NOT_PLAYING;
  const canLeave = fromHere.some((b) => scoreAt(b.id) === null);
  const canReturn = fromHere.some((b) => scoreAt(b.id) === NOT_PLAYING);

  return (
    <div className="mb-5">
      <p className="mb-2 text-[13px] font-medium text-muted">Not playing (won’t count for the team average)</p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={() => {
            set(bar.id, isOut ? null : NOT_PLAYING);
            toast(isOut ? `${player.name} plays ${bar.name}` : `${player.name} skips ${bar.name}`);
          }}
        >
          {isOut ? "Play this bar" : "Skip this bar"}
        </Button>
        {canLeave || !canReturn ? (
          <Button
            disabled={!canLeave}
            onClick={() => {
              // Only fills gaps: a score already entered for this bar stays.
              for (const b of fromHere) if (scoreAt(b.id) === null) set(b.id, NOT_PLAYING);
              toast(`${player.name} is out for the night`);
            }}
          >
            Out for the night
          </Button>
        ) : (
          <Button
            onClick={() => {
              for (const b of fromHere) if (scoreAt(b.id) === NOT_PLAYING) set(b.id, null);
              toast(`${player.name} is back in`);
            }}
          >
            Back in
          </Button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Penalties & bonuses sheet
// ---------------------------------------------------------------------------

type Target = { kind: "player"; player: PlayerRow } | { kind: "team"; team: TeamRow };

function PenaltySheet({ target, bar, onClose }: { target: Target; bar: BarRow | null; onClose: () => void }) {
  const { penaltyTypes, penaltyLog, bars } = useSnapshot();
  const { submit } = useEvent();
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [value, setValue] = useState(1);
  const [note, setNote] = useState("");

  const name = target.kind === "player" ? target.player.name : target.team.name;
  const targetIds = target.kind === "player" ? { playerId: target.player.id } : { teamId: target.team.id };
  const entries = penaltyLog.filter((p) => (target.kind === "player" ? p.player_id === target.player.id : p.team_id === target.team.id));
  const barName = (id: string | null) => bars.find((b) => b.id === id)?.name;

  function add(input: { penaltyTypeId?: string; label?: string; strokes?: number; note?: string }, display: string) {
    submit({ action: "addPenalty", id: newId(), barId: bar?.id ?? null, ...targetIds, ...input });
    toast(`${display} for ${name}`);
  }

  return (
    <Sheet open onClose={onClose} title={name}>
      {target.kind === "player" && bar && <NotPlaying player={target.player} bar={bar} />}
      <p className="mb-2 text-[13px] font-medium text-muted">Penalties</p>
      {penaltyTypes.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {penaltyTypes.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => add({ penaltyTypeId: t.id, note: note.trim() }, `${t.name} ${formatStrokesDelta(t.strokes)}`)}
              className="flex min-h-14 items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3.5 text-left text-sm font-semibold active:bg-line"
            >
              <span className="line-clamp-2">{t.name}</span>
              <span
                className={cx(
                  "tabular inline-flex h-8 min-w-11 items-center justify-center rounded-xl text-[15px] font-bold",
                  t.strokes < 0 ? "bg-accent text-accent-ink" : "bg-hot text-white",
                )}
              >
                {formatStrokesDelta(t.strokes)}
              </span>
            </button>
          ))}
        </div>
      )}

      <details className="mt-4 rounded-2xl bg-surface-2 px-4 py-1">
        <summary className="flex min-h-12 cursor-pointer items-center text-sm font-semibold text-muted">Custom penalty / note</summary>
        <div className="space-y-4 pb-4 pt-2">
          <Field label="Note (also attached to catalog penalties)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          <Field label="Label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="e.g. House rule" />
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Value in sips</span>
            <div className="flex items-center gap-2">
              <IconButton label="Less" onClick={() => setValue((v) => (v - 1 === 0 ? -1 : Math.max(-10, v - 1)))} className="bg-surface">
                −
              </IconButton>
              <span className="tabular w-10 text-center text-xl font-bold">{formatStrokesDelta(value)}</span>
              <IconButton label="More" onClick={() => setValue((v) => (v + 1 === 0 ? 1 : Math.min(10, v + 1)))} className="bg-surface">
                +
              </IconButton>
            </div>
          </div>
          <Button
            block
            disabled={!label.trim()}
            onClick={() => {
              add({ label: label.trim(), strokes: value, note: note.trim() }, `${label.trim()} ${formatStrokesDelta(value)}`);
              setLabel("");
            }}
          >
            <PlusIcon size={18} /> Add
          </Button>
        </div>
      </details>

      <p className="mb-2 mt-6 text-[13px] font-medium text-muted">So far</p>
      {entries.length === 0 ? (
        <p className="text-sm text-faint">Nothing yet.</p>
      ) : (
        <ul className="divide-y divide-line rounded-2xl bg-surface-2">
          {entries.map((p) => (
            <li key={p.id} className="flex items-center gap-3 pl-4">
              <span className={cx("tabular w-8 font-bold", p.strokes < 0 ? "text-brand" : "text-danger")}>{formatStrokesDelta(p.strokes)}</span>
              <span className="min-w-0 flex-1 py-2.5">
                <span className="block truncate text-sm font-semibold">{p.label}</span>
                <span className="block truncate text-xs text-muted">
                  {timeOf(p.created_at)}
                  {barName(p.bar_id) && ` · ${barName(p.bar_id)}`}
                  {p.note && ` · ${p.note}`}
                </span>
              </span>
              <IconButton label={`Remove ${p.label}`} onClick={() => submit({ action: "deletePenalty", penaltyId: p.id })}>
                <CloseIcon size={18} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Score entry: one bar at a time, big steppers per player
// ---------------------------------------------------------------------------

function SyncLine() {
  const { queue, live } = useEvent();
  const n = queue.pending.length;
  return (
    <p className={cx("mb-1 flex items-center gap-2 text-xs font-semibold", n ? "text-text" : "text-muted")} aria-live="polite">
      <span className={cx("size-2 rounded-full", n ? "animate-pulse bg-accent ring-2 ring-text/20" : "bg-[#1baf7a]")} />
      {n === 0
        ? "All entries synced"
        : queue.offline || live === "offline"
          ? `${n} pending – will be sent once you're back online`
          : `${n} pending – sending…`}
    </p>
  );
}

function ScoreInput() {
  const snap = useSnapshot();
  const { submit, code } = useEvent();
  const { bars, players, teams, scores, penaltyLog, event } = snap;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [confirmNext, setConfirmNext] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const bar = bars.find((b) => b.id === selectedId) ?? bars.find((b) => b.id === event.current_bar_id) ?? bars[0] ?? null;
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
        No bars yet.{" "}
        <Link href={`/e/${code}/admin`} className="font-semibold text-brand">
          Add the route in Admin
        </Link>
      </Empty>
    );
  }
  if (players.length === 0) return <Empty>No players yet.</Empty>;

  const idx = bars.indexOf(bar);
  const next = bars[idx + 1] ?? null;
  const missing = missingByBar(snap)[idx].missing;
  const strokesOf = (playerId: string) => scores.find((s) => s.bar_id === bar.id && s.player_id === playerId)?.strokes ?? null;
  const groups: { team: TeamRow | null; members: PlayerRow[] }[] = [
    ...teams.map((t) => ({ team: t, members: players.filter((p) => p.team_id === t.id) })),
    { team: null, members: players.filter((p) => !p.team_id || !teams.some((t) => t.id === p.team_id)) },
  ].filter((g) => g.members.length > 0);

  function goToNext() {
    if (!next) return;
    submit({ action: "setCurrentBar", barId: next.id });
    setSelectedId(next.id);
    setConfirmNext(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div>
      <div ref={chipsRef} className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1 no-scrollbar" role="tablist" aria-label="Choose bar">
        {bars.map((b, i) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            aria-selected={b.id === bar.id}
            onClick={() => setSelectedId(b.id)}
            className={cx(
              "flex min-h-12 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors",
              b.id === bar.id ? "bg-text text-white [&>span:first-child]:text-accent-bright" : "bg-surface text-muted shadow-[var(--shadow-card)]",
            )}
          >
            <span className={cx("tabular font-bold", b.id === event.current_bar_id ? "text-text" : "text-faint")}>{i + 1}</span>
            <span className="max-w-28 truncate">{b.name}</span>
          </button>
        ))}
      </div>

      <Card className={cx("mb-3 p-4", bar.id === event.current_bar_id && "ring-2 ring-accent")}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted">
              Hole {idx + 1} of {bars.length}
              {bar.id === event.current_bar_id && <span className="font-semibold text-brand"> · current</span>}
            </p>
            <p className="truncate font-display text-lg font-semibold tracking-tight">{bar.name}</p>
            {bar.drink && <p className="text-sm text-muted">{bar.drink}</p>}
          </div>
        </div>
      </Card>

      <SyncLine />
      <p className="mb-4 text-xs text-muted">Tap a name for penalties or if someone isn’t playing.</p>

      {groups.map(({ team, members }) => (
        <section key={team?.id ?? "none"} className="mb-5">
          <div className="mb-2 flex items-center justify-between">
            <p>
              <span
                className="mr-2 inline-block size-2.5 rounded-full align-middle"
                style={{ background: team ? teamHex(team.color) : "var(--color-faint)" }}
              />
              <span className="text-sm font-semibold">{team?.name ?? "No team"}</span>
            </p>
            {team && (
              <button
                type="button"
                onClick={() => setTarget({ kind: "team", team })}
                className="min-h-10 px-1 text-xs font-semibold text-muted active:text-text"
              >
                Team penalty
              </button>
            )}
          </div>
          <Card className="divide-y divide-line">
            {members.map((p) => {
              const value = strokesOf(p.id);
              const pens = penaltyLog.filter((x) => x.player_id === p.id && x.bar_id === bar.id);
              const net = pens.reduce((s, x) => s + x.strokes, 0);
              return (
                <div key={p.id} className="flex items-center gap-3 py-2.5 pl-3 pr-2">
                  <button
                    type="button"
                    onClick={() => setTarget({ kind: "player", player: p })}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left"
                    aria-label={`${p.name}: penalties and not playing`}
                  >
                    <Avatar name={p.name} color={team?.color} size={36} />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium">{p.name}</span>
                      <span className="block truncate text-xs text-muted">
                        {value === NOT_PLAYING ? "Not playing" : value !== null ? `${value} sip${value === 1 ? "" : "s"}` : "No score yet"}
                        {net !== 0 && <span className={cx("font-bold", net < 0 ? "text-brand" : "text-danger")}> · {formatStrokesDelta(net)}</span>}
                      </span>
                    </span>
                  </button>
                  <Stepper
                    label={`Sips ${p.name}`}
                    value={value}
                    onChange={(v) => submit({ action: "setScore", barId: bar.id, playerId: p.id, strokes: v })}
                  />
                </div>
              );
            })}
          </Card>
        </section>
      ))}

      {next && (
        <Button
          variant="primary"
          block
          onClick={() => (missing.length > 0 ? setConfirmNext(true) : goToNext())}
        >
          On to hole {idx + 2}: {next.name} <ChevronRightIcon size={18} />
        </Button>
      )}

      {!next && (
        <Button variant="primary" block onClick={() => setConfirmEnd(true)}>
          Finish event <ChevronRightIcon size={18} />
        </Button>
      )}
      <FinishEventSheet open={confirmEnd} onClose={() => setConfirmEnd(false)} />

      <Sheet open={confirmNext} onClose={() => setConfirmNext(false)} title="Scores missing">
        <p className="text-sm leading-relaxed text-muted">
          <span className="font-semibold text-text">{missing.map((p) => p.name).join(", ")}</span> {missing.length === 1 ? "has" : "have"} no score at{" "}
          {bar.name}. This bar won’t count until everyone has a score or is marked as not playing.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button onClick={goToNext}>Move on anyway</Button>
          <Button variant="primary" onClick={() => setConfirmNext(false)}>
            Add scores
          </Button>
        </div>
      </Sheet>

      {target && <PenaltySheet target={target} bar={bar} onClose={() => setTarget(null)} />}
    </div>
  );
}

export function EnterView() {
  const { admin, snapshot, code } = useEvent();
  const finished = snapshot?.event.status === "finished";

  if (!admin) {
    return (
      <div className="pt-10 text-center">
        <h1 className="font-display text-2xl font-semibold">Admin only</h1>
        <p className="mt-2 text-muted">Only the admin enters scores.</p>
        <Link href={`/e/${code}`} className="mt-6 inline-block font-semibold text-brand">
          Go to leaderboard
        </Link>
      </div>
    );
  }

  return (
    <div>
      <PageTitle eyebrow="Admin">Enter scores</PageTitle>
      {finished ? <Empty>The event has finished. Reopen it in Admin to make corrections.</Empty> : <ScoreInput />}
    </div>
  );
}
