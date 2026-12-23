"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatScore, openBars, type Standings, type TeamStanding } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import type { EventSnapshot } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ChevronDownIcon } from "../icons";
import { OpenBarsNotice } from "../open-bars-notice";
import { Rules } from "../rules";
import { Avatar, List, cx } from "../ui";
import { Ceremony } from "./ceremony";

const spring = { type: "spring", stiffness: 300, damping: 32 } as const;

// ---------------------------------------------------------------------------
// Where we are: the one solid block of color
// ---------------------------------------------------------------------------

function NowPlaying() {
  const { bars, event } = useSnapshot();
  const { code } = useEvent();
  if (bars.length === 0) return null;
  const idx = Math.max(0, bars.findIndex((b) => b.id === event.current_bar_id));
  const bar = bars[idx];
  return (
    <Link href={`/e/${code}/route`} className="mb-4 flex items-center gap-3 rounded-2xl bg-accent px-4 py-3.5 text-accent-ink active:brightness-95">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-semibold">{bar.name}</span>
        {bar.drink && <span className="block truncate text-sm text-white/80">{bar.drink}</span>}
      </span>
      <span className="tabular text-[17px] font-semibold" aria-label={`Bar ${idx + 1} of ${bars.length}`}>
        {idx + 1}/{bars.length}
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Standings: one list, tap a team for its players
// ---------------------------------------------------------------------------

function TeamRow({ t }: { t: TeamStanding }) {
  const { meId, code } = useEvent();
  const [open, setOpen] = useState(false);
  const members = [...t.members].sort((a, b) => a.total - b.total || a.player.name.localeCompare(b.player.name, "en"));

  return (
    <motion.li layout="position" transition={spring}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-16 w-full items-center gap-3 px-4 text-left active:bg-surface-2"
      >
        <span className="tabular w-4 shrink-0 text-[15px] text-muted">{t.rank ?? "–"}</span>
        <span className="size-3 shrink-0 rounded-full" style={{ background: teamHex(t.team.color) }} />
        <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{t.team.name}</span>
        <span className={cx("tabular text-[24px] font-bold", t.rank === 1 && "text-brand")}>{formatScore(t.total)}</span>
        <ChevronDownIcon size={16} className={cx("shrink-0 text-faint transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            {members.map((m) => (
              <li key={m.player.id}>
                <Link href={`/e/${code}/scorecard`} className="flex min-h-12 items-center gap-3 pl-11 pr-11 text-[15px] active:bg-surface-2">
                  <Avatar name={m.player.name} color={t.team.color} size={28} />
                  <span className={cx("min-w-0 flex-1 truncate", m.player.id === meId && "font-semibold")}>{m.player.name}</span>
                  {m.penalties > 0 && <span className="tabular text-xs font-semibold text-danger">+{m.penalties}</span>}
                  <span className="tabular w-6 text-right">{m.total}</span>
                </Link>
              </li>
            ))}
            {t.teamAdjustment !== 0 && (
              <li className="flex min-h-10 items-center pl-11 pr-11 text-[15px] text-muted">
                <span className="flex-1">Team</span>
                <span className="tabular">{t.teamAdjustment > 0 ? `+${t.teamAdjustment}` : t.teamAdjustment}</span>
              </li>
            )}
            <li className="h-2" aria-hidden="true" />
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.li>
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
    <div>
      <div className="mb-2">
        <div className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Legend">
          {series.map((s) => (
            <span key={s.teamId} className="inline-flex items-center gap-1 text-xs text-muted">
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
    </div>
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
      {teams.length === 0 ? (
        admin && (
          <Link href={`/e/${code}/admin?s=players`} className="flex min-h-12 items-center justify-center rounded-2xl bg-accent-soft font-semibold text-brand">
            Create teams
          </Link>
        )
      ) : (
        <>
          <List>
            <ul className="divide-y divide-line">
              {standings.teams.map((t) => (
                <TeamRow key={t.team.id} t={t} />
              ))}
            </ul>
          </List>
          {counted > 0 && (
            <p className="mt-2 text-xs text-muted">
              Ø sips per player · {counted} {counted === 1 ? "bar" : "bars"}
            </p>
          )}
          {admin && <OpenBarsNotice bars={gaps} code={code} className="mt-4" />}
        </>
      )}
      {/* Until the first bar counts there is nothing to rank: a good moment for the rules. */}
      {counted === 0 && (
        <div className="mt-8">
          <Rules />
        </div>
      )}
      {progress.holes >= 2 && (
        <div className="mt-8">
          <ProgressChart series={progress.series} holes={progress.holes} barNames={snap.bars.map((b) => b.name)} />
        </div>
      )}
    </div>
  );
}
