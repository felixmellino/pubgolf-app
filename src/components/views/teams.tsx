"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_TEAM_SIZE, MAX_TEAM_SIZE, currentTeamSize, teamsToCome } from "@/lib/draw";
import { teamHex } from "@/lib/teams";
import type { PlayerRow, TeamRow } from "@/lib/types";
import { TeamSheet } from "../admin/players-section";
import { useEvent, useSnapshot } from "../event-provider";
import { ChevronRightIcon } from "../icons";
import { Avatar, Button, Empty, List, Sheet, Stepper } from "../ui";

const SPIN_SECONDS = 4.5;
/** How long the drawn name stays on the wheel before its slice goes. */
const HOLD_SECONDS = 1.2;

// ---------------------------------------------------------------------------
// The wheel: one slice per name, pointer at the top
// ---------------------------------------------------------------------------

const R = 150;
const SLICES = [
  { fill: "var(--color-accent)", ink: "var(--color-accent-ink)" },
  { fill: "var(--color-accent-soft)", ink: "var(--color-text)" },
];
/** Keeps the last slice apart from the first when the number of names is odd. */
const ODD_SLICE = { fill: "var(--color-accent-bright)", ink: "var(--color-text)" };

function point(deg: number): string {
  const rad = ((deg - 90) * Math.PI) / 180;
  return `${(R * Math.cos(rad)).toFixed(3)} ${(R * Math.sin(rad)).toFixed(3)}`;
}

function Wheel({ names, rotate }: { names: string[]; rotate: ReturnType<typeof useMotionValue<number>> }) {
  const n = names.length;
  const step = 360 / n;
  return (
    <div className="relative mx-auto w-full max-w-[17rem]" role="img" aria-label={`Wheel: ${names.join(", ")}`}>
      <span
        aria-hidden="true"
        className="absolute -top-1 left-1/2 z-10 -translate-x-1/2 border-x-[11px] border-t-[20px] border-x-transparent border-t-text"
      />
      <motion.svg viewBox="-152 -152 304 304" className="block w-full" style={{ rotate }} aria-hidden="true">
        {names.map((name, i) => {
          const slice = n % 2 === 1 && i === n - 1 && n > 1 ? ODD_SLICE : SLICES[i % 2];
          return (
            <g key={name}>
              {n === 1 ? (
                <circle r={R} fill={slice.fill} />
              ) : (
                <path d={`M0 0 L${point(i * step)} A${R} ${R} 0 0 1 ${point((i + 1) * step)} Z`} fill={slice.fill} />
              )}
              <text
                transform={`rotate(${(i + 0.5) * step}) translate(0 ${-R + 14}) rotate(90)`}
                dominantBaseline="central"
                fontSize={n > 14 ? 11 : 16}
                fontWeight={600}
                fill={slice.ink}
              >
                {name.length > 11 ? `${name.slice(0, 10)}…` : name}
              </text>
            </g>
          );
        })}
        <circle r={16} fill="var(--color-surface)" />
      </motion.svg>
    </div>
  );
}

/** Stop somewhere inside the slice, not always dead center. */
function stopWithinSlice(): number {
  return 0.15 + Math.random() * 0.7;
}

// ---------------------------------------------------------------------------
// The draw: the server picks, every phone plays the same result
// ---------------------------------------------------------------------------

export function TeamsView() {
  const { teams, players, event, penaltyLog } = useSnapshot();
  const { admin, runAdmin, meId } = useEvent();
  const reduced = useReducedMotion();
  const rotate = useMotionValue(0);
  // Players whose team this screen has already revealed. Whoever has one on opening counts as revealed.
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set(players.filter((p) => p.team_id).map((p) => p.id)));
  const [landed, setLanded] = useState<string | null>(null);
  /** The admin's own spin: only that one turns the wheel here, teams edited by hand just show up. */
  const [spin, setSpin] = useState<{ busy: boolean; id: string | null }>({ busy: false, id: null });
  const sending = useRef(false);
  const [chosenSize, setChosenSize] = useState<number | null>(null);
  const [editTeam, setEditTeam] = useState<TeamRow | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const order = new Map(teams.map((t, i) => [t.id, i]));
  const pending = players
    .filter((p) => p.team_id && !revealed.has(p.id))
    .sort((a, b) => (order.get(a.team_id!) ?? 0) - (order.get(b.team_id!) ?? 0));
  const returned = players.filter((p) => !p.team_id && revealed.has(p.id));
  const next = (admin ? (spin.busy ? null : pending.find((p) => p.id === spin.id)) : pending.at(-1)) ?? null;
  // Back on the wheel after a change by hand, or placed without a spin here: catch up without replaying.
  const silent = admin && spin.busy ? [] : pending.filter((p) => p !== next);
  if (returned.length > 0 || silent.length > 0) {
    const set = new Set(revealed);
    returned.forEach((p) => set.delete(p.id));
    silent.forEach((p) => set.add(p.id));
    setRevealed(set);
    if (returned.some((p) => p.id === landed)) setLanded(null);
    if (returned.some((p) => p.id === spin.id)) setSpin({ busy: false, id: null });
  }

  const onWheel = players.filter((p) => !revealed.has(p.id) || !p.team_id);
  const undrawn = players.filter((p) => !p.team_id).length;
  const waiting = spin.busy || (spin.id !== null && players.some((p) => p.id === spin.id && !p.team_id));
  const size = chosenSize ?? currentTeamSize(teams, players);
  const editable = !!admin && event.status !== "finished";
  const settled = !waiting && next === null;

  const nextId = next?.id ?? null;
  const wheelKey = onWheel.map((p) => p.id).join();
  useEffect(() => {
    if (!nextId) return;
    const ids = wheelKey.split(",");
    const step = 360 / ids.length;
    const stop = 360 - (ids.indexOf(nextId) + stopWithinSlice()) * step;
    const from = rotate.get() % 360;
    rotate.set(from);
    let hold: ReturnType<typeof setTimeout> | undefined;
    const turn = animate(rotate, 360 * 6 + stop, {
      duration: reduced ? 0 : SPIN_SECONDS,
      ease: [0.12, 0.7, 0.1, 1],
      onComplete: () => {
        setLanded(nextId);
        hold = setTimeout(() => setRevealed((r) => new Set(r).add(nextId)), HOLD_SECONDS * 1000);
      },
    });
    return () => {
      turn.stop();
      clearTimeout(hold);
    };
  }, [nextId, wheelKey, reduced, rotate]);

  async function draw() {
    if (sending.current) return; // a second tap before the button is disabled
    sending.current = true;
    setSpin({ busy: true, id: null });
    try {
      const { playerId } = await runAdmin<{ playerId: string }>({ action: "drawPlayer", undrawn, size });
      setSpin({ busy: false, id: playerId });
    } catch {
      setSpin({ busy: false, id: null }); // runAdmin already showed the reason.
    } finally {
      sending.current = false;
    }
  }

  // A name shows up below the moment the wheel stops on it, never earlier.
  const visible = (p: PlayerRow) => revealed.has(p.id) || p.id === landed;
  const winner = landed && (!next || next.id === landed) ? players.find((p) => p.id === landed && p.team_id) : undefined;
  const winnerTeam = winner && teams.find((t) => t.id === winner.team_id);
  const drawing = onWheel.length > 0;

  if (players.length === 0) return <Empty>No players yet</Empty>;

  const rows = [
    ...teams.map((t) => ({ team: t as TeamRow | null, id: t.id, name: t.name, color: t.color as string | null, members: players.filter((p) => p.team_id === t.id && visible(p)) })),
    ...Array.from({ length: teamsToCome(teams, players, size) }, (_, i) => ({ team: null, id: `next-${i}`, name: "", color: null, members: [] as PlayerRow[] })),
  ];

  return (
    <div>
      {drawing && <Wheel names={onWheel.map((p) => p.name)} rotate={rotate} />}
      {(drawing || winner) && (
        <div className="flex h-16 items-center justify-center" aria-live="polite">
          <AnimatePresence mode="wait">
            {winner && winnerTeam && (
              <motion.p
                key={winner.id}
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 22 }}
                className="flex min-w-0 items-center gap-3"
              >
                <Avatar name={winner.name} color={winnerTeam.color} size={44} />
                <span className="truncate text-[28px] font-bold tracking-tight">{winner.name}</span>
                <span className="shrink-0 text-[17px] text-muted">{winnerTeam.name}</span>
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      )}
      {editable && drawing && (
        <div className="mb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[17px] font-medium">Per team</span>
            <Stepper label="Players per team" value={size} min={DEFAULT_TEAM_SIZE} max={MAX_TEAM_SIZE} onChange={(v) => setChosenSize(v ?? DEFAULT_TEAM_SIZE)} />
          </div>
          <Button variant="primary" block disabled={!settled || undrawn === 0} onClick={() => void draw()}>
            Spin
          </Button>
        </div>
      )}
      <List>
        {rows.map((t) => (
          <div key={t.id} className="relative flex min-h-14 items-center gap-3 px-4 py-2">
            {editable && t.team && (
              <button type="button" aria-label={`Edit ${t.name}`} disabled={!settled} onClick={() => setEditTeam(t.team)} className="absolute inset-0 active:bg-text/5" />
            )}
            <span className="size-3 shrink-0 rounded-full" style={{ background: t.color ? teamHex(t.color) : "var(--color-line-strong)" }} />
            <div className="min-w-0 flex-1">
              {t.name && <p className="mb-1 truncate text-xs font-semibold text-muted">{t.name}</p>}
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {t.members.map((p) => (
                  <motion.span key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex min-w-0 items-center gap-2">
                    <Avatar name={p.name} color={t.color} size={32} />
                    <span className={p.id === meId ? "truncate text-[17px] font-semibold" : "truncate text-[17px]"}>{p.name}</span>
                  </motion.span>
                ))}
                {Array.from({ length: drawing ? Math.max(0, size - t.members.length) : 0 }, (_, i) => (
                  <span key={i} aria-hidden="true" className="size-8 rounded-full border-2 border-dashed border-line-strong" />
                ))}
              </div>
            </div>
            {editable && t.team && <ChevronRightIcon size={18} className="shrink-0 text-faint" />}
          </div>
        ))}
      </List>
      {editable && teams.length > 0 && (
        <Button variant="ghost" block className="mt-4" disabled={!settled} onClick={() => setConfirmReset(true)}>
          Draw again
        </Button>
      )}
      {editTeam && <TeamSheet team={editTeam} onClose={() => setEditTeam(null)} />}
      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Remove all teams?">
        <p className="text-[15px] text-muted">
          Sips stay.{penaltyLog.some((p) => p.team_id) && " Team penalties are deleted."}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirmReset(false)}>Cancel</Button>
          <Button
            variant="danger"
            disabled={resetting}
            onClick={async () => {
              setResetting(true);
              try {
                await runAdmin({ action: "resetTeams" });
                setConfirmReset(false);
              } catch {
                // runAdmin already showed the reason.
              } finally {
                setResetting(false);
              }
            }}
          >
            Remove
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
