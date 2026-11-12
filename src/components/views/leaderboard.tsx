"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatToPar, type TeamStanding } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import type { EventSnapshot } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { BeerIcon, ChevronRightIcon, CrownIcon } from "../icons";
import { Avatar, Card, Empty, SectionTitle } from "../ui";
import { Ceremony } from "./ceremony";

const spring = { type: "spring", stiffness: 300, damping: 32 } as const;

function hasResult(t: TeamStanding) {
  return t.rank !== null;
}

// ---------------------------------------------------------------------------
// Hero: who leads, with how many sips
// ---------------------------------------------------------------------------

function LeaderHero({ teams }: { teams: TeamStanding[] }) {
  const { meId } = useEvent();
  const ranked = teams.filter(hasResult);
  const leader = ranked[0];
  if (!leader) {
    return (
      <Card className="overflow-hidden">
        <div className="h-2 bg-accent" />
        <div className="p-5">
          <p className="text-[13px] font-semibold text-muted">Noch kein Schluck gezählt</p>
          <p className="mt-1 font-display text-[26px] font-extrabold leading-tight tracking-tight">Gleich geht’s los 🍻</p>
        </div>
      </Card>
    );
  }
  const coLeaders = ranked.filter((t) => t.rank === 1);
  const runnerUp = ranked.find((t) => t.rank !== 1);
  const lead = runnerUp ? runnerUp.toPar - leader.toPar : 0;
  const color = teamHex(leader.team.color);

  return (
    <motion.div layout transition={spring}>
      <Card className="relative overflow-hidden">
        {/* Team-colored wash; text stays ink for contrast. */}
        <div className="absolute inset-0 opacity-[0.13]" style={{ background: `linear-gradient(135deg, ${color} 0%, transparent 70%)` }} />
        <div className="absolute inset-y-0 left-0 w-2" style={{ background: color }} />
        <div className="relative p-5 pl-6">
          <div className="flex items-center gap-2 text-[13px] font-bold">
            <CrownIcon size={18} className="text-[#d99a00]" />
            {coLeaders.length > 1 ? "Gleichstand an der Spitze" : "Führt"}
          </div>
          <p className="mt-1 truncate font-display text-[30px] font-black leading-tight tracking-tight">
            {coLeaders.map((t) => t.team.name).join(" & ")}
          </p>
          <div className="mt-3 flex items-end gap-6">
            <div>
              <p className="tabular text-[56px] font-black leading-[0.9]">{leader.total}</p>
              <p className="mt-1 text-xs font-semibold text-muted">Schlucke</p>
            </div>
            <div className="pb-1">
              <p className="tabular text-[22px] font-extrabold leading-none">{formatToPar(leader.toPar)}</p>
              <p className="mt-1 text-xs font-semibold text-muted">zum Par</p>
            </div>
            {runnerUp && coLeaders.length === 1 && (
              <div className="pb-1">
                <p className="tabular text-[22px] font-extrabold leading-none">{lead}</p>
                <p className="mt-1 text-xs font-semibold text-muted">Vorsprung</p>
              </div>
            )}
          </div>
          <div className="mt-4 flex -space-x-2">
            {leader.members.map((m) => (
              <Avatar key={m.player.id} name={m.player.name} color={leader.team.color} size={34} ring={m.player.id === meId} />
            ))}
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Now / next bar
// ---------------------------------------------------------------------------

function NowNext() {
  const { bars, event } = useSnapshot();
  const { code } = useEvent();
  if (bars.length === 0) return null;
  const idx = bars.findIndex((b) => b.id === event.current_bar_id);
  const current = idx >= 0 ? bars[idx] : null;
  const next = bars[idx + 1] ?? (idx < 0 ? bars[0] : null);
  return (
    <Link href={`/e/${code}/route`} className="mt-3 block">
      <Card className="flex items-center gap-4 p-4">
        <span className="tabular flex size-11 shrink-0 items-center justify-center rounded-full bg-text text-lg font-black text-white">
          {current ? idx + 1 : "–"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-muted">{current ? "Jetzt" : "Start"}</p>
          <p className="truncate font-display text-[17px] font-extrabold tracking-tight">{current?.name ?? "Noch nicht gestartet"}</p>
          <p className="truncate text-xs text-muted">
            {current ? `Par ${current.par}${current.drink ? ` · ${current.drink}` : ""}` : ""}
            {next ? `${current ? " · " : ""}Danach: ${next.name}` : current ? " · Letzte Bar" : ""}
          </p>
        </div>
        <ChevronRightIcon size={20} className="text-faint" />
      </Card>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Sips per team (ranked bars, direct labels)
// ---------------------------------------------------------------------------

function SipsBars({ teams }: { teams: TeamStanding[] }) {
  const max = Math.max(1, ...teams.map((t) => t.total));
  const leader = teams.find((t) => t.rank === 1);
  return (
    <Card className="p-5">
      <ul className="space-y-4">
        {teams.map((t) => {
          const gap = leader && t.rank !== null && t.rank !== 1 ? t.toPar - leader.toPar : null;
          return (
            <motion.li key={t.team.id} layout transition={spring}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <p className="flex min-w-0 items-baseline gap-2">
                  <span className="tabular w-5 shrink-0 text-sm font-extrabold text-muted">{t.rank ?? "–"}</span>
                  <span className="truncate font-display text-[15px] font-bold">{t.team.name}</span>
                </p>
                <p className="flex shrink-0 items-baseline gap-2">
                  {gap !== null && gap > 0 && <span className="tabular text-xs font-semibold text-muted">+{gap}</span>}
                  <span className="tabular text-[20px] font-black">{t.total}</span>
                </p>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: teamHex(t.team.color) }}
                  initial={{ width: 0 }}
                  animate={{ width: `${(t.total / max) * 100}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 22 }}
                />
              </div>
            </motion.li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-muted">Schlucke inkl. Strafen · weniger ist besser</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Progress chart: cumulative sips per team, hole by hole
// ---------------------------------------------------------------------------

interface Series {
  teamId: string;
  name: string;
  color: string;
  values: number[]; // cumulative, index 0 = start (0), i = after hole i
}

function buildSeries(snap: EventSnapshot): { series: Series[]; holes: number } {
  const { bars, teams, players, scores, penaltyLog } = snap;
  const barIndex = new Map(bars.map((b, i) => [b.id, i]));
  const lastPlayed = Math.max(-1, ...scores.map((s) => barIndex.get(s.bar_id) ?? -1));
  const holes = lastPlayed + 1;
  const teamOfPlayer = new Map(players.map((p) => [p.id, p.team_id]));

  const series = teams.map((team) => {
    const perHole = new Array<number>(holes).fill(0);
    for (const s of scores) {
      const i = barIndex.get(s.bar_id);
      if (i !== undefined && i < holes && teamOfPlayer.get(s.player_id) === team.id) perHole[i] += s.strokes;
    }
    for (const p of penaltyLog) {
      const owner = p.team_id ?? (p.player_id ? teamOfPlayer.get(p.player_id) : null);
      if (owner !== team.id || holes === 0) continue;
      const i = p.bar_id ? barIndex.get(p.bar_id) : undefined;
      perHole[i !== undefined && i < holes ? i : holes - 1] += p.strokes;
    }
    const values = [0];
    for (const v of perHole) values.push(values[values.length - 1] + v);
    return { teamId: team.id, name: team.name, color: teamHex(team.color), values };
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

  const H = 200;
  const pad = { l: 30, r: 44, t: 12, b: 26 };
  const maxY = Math.max(1, ...series.flatMap((s) => s.values));
  const niceMax = Math.ceil(maxY / 5) * 5;
  const x = (i: number) => pad.l + (i / holes) * (width - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / niceMax) * (H - pad.t - pad.b);
  const ticks = [0, niceMax / 2, niceMax];
  const active = hover ?? null;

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
      acc.push({ ...cur, y: prev && cur.y - prev.y < 14 ? prev.y + 14 : cur.y });
      return acc;
    }, []);

  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1" aria-label="Legende">
        {series.map((s) => (
          <span key={s.teamId} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <span className="inline-block h-[3px] w-4 rounded-full" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <div ref={wrap} className="relative">
        <svg
          width={width}
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          className="block touch-none select-none"
          role="img"
          aria-label="Schlucke kumuliert pro Loch und Team"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--color-faint)" className="tabular">
                {t}
              </text>
            </g>
          ))}
          {Array.from({ length: holes }, (_, i) => (
            <text key={i} x={x(i + 1)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--color-faint)" className="tabular">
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
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle
                cx={x(active ?? holes)}
                cy={y(s.values[active ?? holes])}
                r={5}
                fill={s.color}
                stroke="var(--color-surface)"
                strokeWidth={2}
              />
            </g>
          ))}
          {active === null &&
            ends.map(({ s, y: ly }) => (
              <text key={s.teamId} x={width - pad.r + 10} y={ly + 4} fontSize={12} fontWeight={800} fill="var(--color-text)" className="tabular">
                {s.values[holes]}
              </text>
            ))}
        </svg>
        {active !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-2xl bg-text px-3 py-2 text-white shadow-xl"
            style={{ left: Math.min(Math.max(0, x(active) - 72), width - 150) }}
          >
            <p className="mb-1 truncate text-[11px] font-semibold text-white/70">
              Nach Loch {active} · {barNames[active - 1]}
            </p>
            {[...series]
              .sort((a, b) => a.values[active] - b.values[active])
              .map((s) => (
                <p key={s.teamId} className="flex items-center gap-2 text-xs">
                  <span className="inline-block size-2 rounded-full" style={{ background: s.color }} />
                  <span className="flex-1 truncate">{s.name}</span>
                  <span className="tabular font-bold">{s.values[active]}</span>
                </p>
              ))}
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">Schlucke kumuliert pro Loch · antippen für Details</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Team cards with every player's sips
// ---------------------------------------------------------------------------

function TeamCards({ teams }: { teams: TeamStanding[] }) {
  const { meId } = useEvent();
  return (
    <div className="space-y-3">
      {teams.map((t) => {
        const color = teamHex(t.team.color);
        const members = [...t.members].sort((a, b) => b.total - a.total || a.player.name.localeCompare(b.player.name, "de"));
        return (
          <motion.div key={t.team.id} layout transition={spring}>
            <Card className="overflow-hidden">
              <div className="flex items-center gap-3 px-4 pb-2 pt-4">
                <span className="inline-block size-3 rounded-full" style={{ background: color }} />
                <p className="flex-1 truncate font-display text-[16px] font-extrabold tracking-tight">{t.team.name}</p>
                <p className="tabular text-sm font-bold">
                  {t.total} <span className="font-semibold text-muted">Schlucke</span>
                </p>
              </div>
              {members.length === 0 ? (
                <p className="px-4 pb-4 text-sm text-muted">Noch keine Spieler im Team.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {members.map((m) => (
                    <li key={m.player.id} className="flex items-center gap-3 px-4 py-2.5">
                      <Avatar name={m.player.name} color={t.team.color} size={32} ring={m.player.id === meId} />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                        {m.player.name}
                        {m.player.id === meId && <span className="ml-2 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold">DU</span>}
                      </span>
                      {m.penalties > 0 && (
                        <span className="tabular rounded-full bg-hot-soft px-2 py-0.5 text-[11px] font-bold text-danger">+{m.penalties}</span>
                      )}
                      <span className="tabular w-8 text-right text-[17px] font-extrabold">{m.total}</span>
                    </li>
                  ))}
                </ul>
              )}
              {t.teamAdjustment !== 0 && (
                <p className="border-t border-line px-4 py-2 text-xs font-semibold text-muted">
                  Team-Strafen: {t.teamAdjustment > 0 ? `+${t.teamAdjustment}` : t.teamAdjustment}
                </p>
              )}
            </Card>
          </motion.div>
        );
      })}
    </div>
  );
}

export function LeaderboardView() {
  const snap = useSnapshot();
  const { standings, admin, code } = useEvent();
  const { event, teams } = snap;
  const progress = useMemo(() => buildSeries(snap), [snap]);

  if (event.status === "finished") return <Ceremony />;

  if (teams.length === 0) {
    return (
      <div>
        <h1 className="mb-4 font-display text-[32px] font-extrabold tracking-tight">Leaderboard</h1>
        <Empty>
          Noch keine Teams.{" "}
          {admin ? (
            <Link href={`/e/${code}/admin`} className="font-semibold text-brand">
              Teams anlegen
            </Link>
          ) : (
            "Der Admin stellt gleich die Teams zusammen."
          )}
        </Empty>
      </div>
    );
  }

  return (
    <div>
      <LeaderHero teams={standings.teams} />
      <NowNext />
      <SectionTitle>
        <span className="inline-flex items-center gap-2">
          <BeerIcon size={18} /> Schlucke pro Team
        </span>
      </SectionTitle>
      <SipsBars teams={standings.teams} />
      {progress.holes >= 2 && (
        <>
          <SectionTitle>Verlauf</SectionTitle>
          <ProgressChart series={progress.series} holes={progress.holes} barNames={snap.bars.map((b) => b.name)} />
        </>
      )}
      <SectionTitle>Teams</SectionTitle>
      <TeamCards teams={standings.teams} />
    </div>
  );
}
