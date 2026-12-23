"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatScore, openBars, type Standings, type TeamStanding } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import type { EventSnapshot } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ChevronDownIcon, ChevronRightIcon } from "../icons";
import { HowItWorks } from "../how-it-works";
import { OpenBarsNotice } from "../open-bars-notice";
import { Avatar, Card, Empty, cx } from "../ui";
import { Ceremony } from "./ceremony";

const spring = { type: "spring", stiffness: 300, damping: 32 } as const;

// ---------------------------------------------------------------------------
// Now playing: one quiet line
// ---------------------------------------------------------------------------

function NowPlaying() {
  const { bars, event } = useSnapshot();
  const { code } = useEvent();
  if (bars.length === 0) return null;
  const idx = bars.findIndex((b) => b.id === event.current_bar_id);
  const current = idx >= 0 ? bars[idx] : null;
  const next = bars[idx + 1] ?? (idx < 0 ? bars[0] : null);
  return (
    <Link href={`/e/${code}/route`} className="mb-5 flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
      <span className="relative flex size-2.5 shrink-0">
        {current && <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent" />}
        <span className={cx("relative inline-flex size-2.5 rounded-full", current ? "bg-[#7cb518]" : "bg-faint")} />
      </span>
      <p className="min-w-0 flex-1 truncate text-sm">
        {current ? (
          <>
            <span className="text-muted">Now </span>
            <span className="font-semibold">{current.name}</span>
            {current.drink && <span className="text-muted"> · {current.drink}</span>}
          </>
        ) : (
          <span className="text-muted">Not started yet{next ? ` · first stop ${next.name}` : ""}</span>
        )}
      </p>
      <ChevronRightIcon size={16} className="shrink-0 text-faint" />
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Standings: one list, bars show sips, tap a team for its players
// ---------------------------------------------------------------------------

function TeamRow({ t, max, leaderTotal }: { t: TeamStanding; max: number; leaderTotal: number | null }) {
  const { meId } = useEvent();
  const [open, setOpen] = useState(false);
  const color = teamHex(t.team.color);
  const leading = t.rank === 1;
  const gap = leaderTotal !== null && t.rank !== null && !leading ? t.total - leaderTotal : null;
  const members = [...t.members].sort((a, b) => a.total - b.total || a.player.name.localeCompare(b.player.name, "en"));

  return (
    <motion.li layout transition={spring}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="block w-full px-4 py-3.5 text-left active:bg-surface-2"
      >
        <div className="flex items-center gap-3">
          <span className="tabular w-4 shrink-0 text-sm text-faint">{t.rank ?? "–"}</span>
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
            {t.team.name}
          </span>
          {leading && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-ink">Leading</span>}
          {gap !== null && gap > 0 && <span className="tabular text-xs text-muted">+{formatScore(Math.round(gap * 100) / 100)}</span>}
          <span className="tabular min-w-9 text-right text-lg font-semibold">{formatScore(t.total)}</span>
          <ChevronDownIcon size={16} className={cx("shrink-0 text-faint transition-transform", open && "rotate-180")} />
        </div>
        <div className="ml-[2.375rem] mr-[1.5rem] mt-2 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <motion.div
            className="h-full rounded-full"
            style={{ background: color }}
            initial={{ width: 0 }}
            animate={{ width: `${(t.total / max) * 100}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 22 }}
          />
        </div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            {members.length === 0 && <li className="px-4 pb-3 pl-[3.25rem] text-sm text-muted">No players yet.</li>}
            {members.map((m) => (
              <li key={m.player.id} className="flex items-center gap-2.5 py-1.5 pl-[3.25rem] pr-[2.75rem] text-sm">
                <Avatar name={m.player.name} color={t.team.color} size={22} />
                <span className={cx("min-w-0 flex-1 truncate", m.player.id === meId && "font-semibold")}>{m.player.name}</span>
                {m.penalties > 0 && <span className="tabular text-xs text-danger">+{m.penalties}</span>}
                <span className="tabular w-6 text-right text-muted">{m.total}</span>
              </li>
            ))}
            {t.teamAdjustment !== 0 && (
              <li className="py-1.5 pl-[3.25rem] pr-[2.75rem] text-xs text-muted">
                Team penalties (shared) {t.teamAdjustment > 0 ? `+${t.teamAdjustment}` : t.teamAdjustment}
              </li>
            )}
            <li className="h-2" aria-hidden="true" />
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function StandingsList({ teams }: { teams: TeamStanding[] }) {
  const max = Math.max(1, ...teams.map((t) => t.total));
  const leader = teams.find((t) => t.rank === 1);
  return (
    <Card className="overflow-hidden">
      <ul className="divide-y divide-line">
        {teams.map((t) => (
          <TeamRow key={t.team.id} t={t} max={max} leaderTotal={leader?.total ?? null} />
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Progress chart: cumulative average sips per player and team, hole by hole
// ---------------------------------------------------------------------------

interface Series {
  teamId: string;
  name: string;
  color: string;
  values: number[]; // cumulative average per player; index 0 = start (0), i = after hole i
}

function buildSeries(snap: EventSnapshot, standings: Standings): { series: Series[]; holes: number } {
  const holes = snap.bars.findLastIndex((b) => standings.countedBars.includes(b.id)) + 1;
  // Fixed team order (not by rank), so lines and legend don't jump around.
  const series = snap.teams.flatMap((team) => {
    const t = standings.teams.find((x) => x.team.id === team.id);
    if (!t || t.members.length === 0) return [];
    return [{ teamId: team.id, name: team.name, color: teamHex(team.color), values: [0, ...t.cumulative.slice(0, holes)] }];
  });
  return { series, holes };
}

function ProgressChart({ series, holes, barNames }: { series: Series[]; holes: number; barNames: string[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 150;
  const pad = { l: 26, r: 42, t: 8, b: 22 };
  const maxY = Math.max(1, ...series.flatMap((s) => s.values));
  const niceMax = Math.ceil(maxY / 5) * 5;
  const x = (i: number) => pad.l + (i / holes) * (width - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / niceMax) * (H - pad.t - pad.b);
  const active = hover;

  function onPointer(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const i = Math.round(((px - pad.l) / (width - pad.l - pad.r)) * holes);
    setHover(Math.min(holes, Math.max(1, i)));
  }

  // Direct end labels, nudged apart so they don't collide.
  const ends = series
    .map((s) => ({ s, y: y(s.values[holes]) }))
    .sort((a, b) => a.y - b.y)
    .reduce<{ s: Series; y: number }[]>((acc, cur) => {
      const prev = acc[acc.length - 1];
      acc.push({ ...cur, y: prev && cur.y - prev.y < 13 ? prev.y + 13 : cur.y });
      return acc;
    }, []);

  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">Progress</p>
        <div className="flex flex-wrap justify-end gap-x-3 gap-y-1" aria-label="Legend">
          {series.map((s) => (
            <span key={s.teamId} className="inline-flex items-center gap-1 text-[11px] text-muted">
              <span className="inline-block h-[2px] w-3 rounded-full" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      </div>
      <div ref={wrap} className="relative">
        <svg
          width={width}
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          className="block touch-none select-none"
          role="img"
          aria-label="Cumulative average sips per player, by hole and team"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setHover(null)}
        >
          {[0, niceMax].map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
              <text x={pad.l - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill="var(--color-faint)" className="tabular">
                {t}
              </text>
            </g>
          ))}
          {Array.from({ length: holes }, (_, i) => (
            <text key={i} x={x(i + 1)} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--color-faint)" className="tabular">
              {i + 1}
            </text>
          ))}
          {active !== null && <line x1={x(active)} x2={x(active)} y1={pad.t} y2={H - pad.b} stroke="var(--color-line-strong)" strokeWidth={1} />}
          {series.map((s) => (
            <g key={s.teamId}>
              <polyline
                points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx={x(active ?? holes)} cy={y(s.values[active ?? holes])} r={3.5} fill={s.color} stroke="var(--color-surface)" strokeWidth={1.5} />
            </g>
          ))}
          {active === null &&
            ends.map(({ s, y: ly }) => (
              <text key={s.teamId} x={width - pad.r + 8} y={ly + 3.5} fontSize={11} fill="var(--color-muted)" className="tabular">
                {formatScore(s.values[holes])}
              </text>
            ))}
        </svg>
        {active !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-32 rounded-xl bg-text/90 px-3 py-2 text-white shadow-lg"
            style={{ left: Math.min(Math.max(0, x(active) - 64), width - 136) }}
          >
            <p className="mb-1 truncate text-[11px] text-white/70">
              After {barNames[active - 1]}
            </p>
            {[...series]
              .sort((a, b) => a.values[active] - b.values[active])
              .map((s) => (
                <p key={s.teamId} className="flex items-center gap-2 text-xs">
                  <span className="inline-block size-1.5 rounded-full" style={{ background: s.color }} />
                  <span className="flex-1 truncate">{s.name}</span>
                  <span className="tabular">{formatScore(s.values[active])}</span>
                </p>
              ))}
          </div>
        )}
      </div>
    </Card>
  );
}

export function LeaderboardView() {
  const snap = useSnapshot();
  const { standings, admin, code } = useEvent();
  const { event, teams } = snap;
  const progress = useMemo(() => buildSeries(snap, standings), [snap, standings]);

  if (event.status === "finished") return <Ceremony />;
  // The current bar is naturally incomplete; only point out the ones already left behind.
  const gaps = openBars(snap, event.current_bar_id).filter((o) => o.bar.id !== event.current_bar_id);
  const counted = standings.countedBars.length;

  return (
    <div>
      <NowPlaying />
      <div className="mb-3 flex items-baseline justify-between">
        <h1 className="font-display text-[22px] font-semibold tracking-tight">Leaderboard</h1>
        <span className="text-xs text-muted">avg sips per player · fewest wins</span>
      </div>
      {teams.length === 0 ? (
        <Empty>
          No teams yet.{" "}
          {admin ? (
            <Link href={`/e/${code}/admin`} className="font-semibold text-brand">
              Create teams
            </Link>
          ) : (
            "The admin is putting the teams together."
          )}
        </Empty>
      ) : (
        <>
          <StandingsList teams={standings.teams} />
          <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-xs text-muted">
            {counted === 0
              ? "Ranking starts once a bar has everyone’s score."
              : `${counted} of ${snap.bars.length} bars counted`}
          </p>
          <HowItWorks />
          </div>
          <OpenBarsNotice bars={gaps} className="mt-3" />
        </>
      )}
      {progress.holes >= 2 && (
        <div className="mt-4">
          <ProgressChart series={progress.series} holes={progress.holes} barNames={snap.bars.map((b) => b.name)} />
        </div>
      )}
    </div>
  );
}
