// Leaderboard derivation. Standings are never stored; they are always
// recomputed from scores + penalty_log + bars (SPEC "Scoring").

import type { BarRow, EventSnapshot, PenaltyLogRow, PlayerRow, ScoreRow, TeamRow } from "./types";

export interface PlayerStanding {
  player: PlayerRow;
  team: TeamRow | null;
  /** Sum of sips over all bars the player played. */
  strokes: number;
  /** Sum of positive penalty strokes. */
  penalties: number;
  /** Sum of bonus strokes as a positive number. */
  bonuses: number;
  total: number;
  holesPlayed: number;
  /** Competition rank (1, 2, 2, 4); null until the player has any result. */
  rank: number | null;
  byBar: Record<string, number>;
}

export interface TeamStanding {
  team: TeamRow;
  members: PlayerStanding[];
  /** Average sips per player over the counted bars, plus penalties per member (SPEC A4). Rounded to 2 decimals. */
  total: number;
  /** All sips of the team over the same counted bars, plus its penalties. Shown, but not used for the rank. */
  sips: number;
  /** Sum of penalties/bonuses given to the whole team (not yet divided by its size). */
  teamAdjustment: number;
  /** Running total after each bar in route order (bars that don't count yet add no sips). */
  cumulative: number[];
  rank: number | null;
}

export interface Standings {
  players: PlayerStanding[];
  teams: TeamStanding[];
  /** Ids of the bars that count: every team player has a score or is marked as not playing. */
  countedBars: string[];
}

/** Stored score meaning "not playing at this bar". */
export const NOT_PLAYING = 0;

export interface OpenBar {
  bar: BarRow;
  /** 1-based hole number. */
  hole: number;
  missing: PlayerRow[];
}

type ScoreInputs = Pick<EventSnapshot, "players" | "teams" | "bars" | "scores">;

/** Team players without an entry (score or "not playing") per bar, in route order. */
export function missingByBar(snap: ScoreInputs): OpenBar[] {
  const teamIds = new Set(snap.teams.map((t) => t.id));
  const active = snap.players.filter((p) => p.team_id && teamIds.has(p.team_id));
  const entered = new Set(snap.scores.map((s) => `${s.bar_id}:${s.player_id}`));
  return snap.bars.map((bar, i) => ({ bar, hole: i + 1, missing: active.filter((p) => !entered.has(`${bar.id}:${p.id}`)) }));
}

/** Bars already reached (or with some entries) that still lack scores, so they don't count yet. */
export function openBars(snap: ScoreInputs, currentBarId: string | null): OpenBar[] {
  const currentHole = snap.bars.findIndex((b) => b.id === currentBarId) + 1;
  // "Not playing" entries reach ahead to future bars, so only real scores mean a bar has started.
  const started = new Set(snap.scores.filter((s) => s.strokes !== NOT_PLAYING).map((s) => s.bar_id));
  return missingByBar(snap).filter((o) => o.missing.length > 0 && (o.hole <= currentHole || started.has(o.bar.id)));
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

type Rankable = { total: number; rank: number | null };

function hasResult(s: PlayerStanding) {
  return s.holesPlayed > 0 || !!s.penalties || !!s.bonuses;
}

/** Sorts in place: ranked entries by total sips (fewest first), then name; unranked last. Assigns competition ranks. */
function rank<T extends Rankable>(items: T[], name: (t: T) => string, ranked: (t: T) => boolean): T[] {
  items.sort((a, b) => {
    const ra = ranked(a);
    const rb = ranked(b);
    if (ra !== rb) return ra ? -1 : 1;
    if (ra && rb && a.total !== b.total) return a.total - b.total;
    return name(a).localeCompare(name(b), "en");
  });
  let prev: T | null = null;
  items.forEach((item, i) => {
    if (!ranked(item)) {
      item.rank = null;
      return;
    }
    item.rank = prev && prev.total === item.total ? prev.rank : i + 1;
    prev = item;
  });
  return items;
}

export function computeStandings(
  snap: Pick<EventSnapshot, "players" | "teams" | "bars" | "scores" | "penaltyLog">,
): Standings {
  const barsById = new Map<string, BarRow>(snap.bars.map((b) => [b.id, b]));
  const teamsById = new Map<string, TeamRow>(snap.teams.map((t) => [t.id, t]));

  const scoresByPlayer = new Map<string, ScoreRow[]>();
  for (const s of snap.scores) {
    if (!barsById.has(s.bar_id)) continue;
    const list = scoresByPlayer.get(s.player_id) ?? [];
    list.push(s);
    scoresByPlayer.set(s.player_id, list);
  }

  const penaltiesByPlayer = new Map<string, PenaltyLogRow[]>();
  const teamAdjustments = new Map<string, number>();
  for (const p of snap.penaltyLog) {
    if (p.player_id) {
      const list = penaltiesByPlayer.get(p.player_id) ?? [];
      list.push(p);
      penaltiesByPlayer.set(p.player_id, list);
    } else if (p.team_id) {
      teamAdjustments.set(p.team_id, (teamAdjustments.get(p.team_id) ?? 0) + p.strokes);
    }
  }

  const players: PlayerStanding[] = snap.players.map((player) => {
    const scores = scoresByPlayer.get(player.id) ?? [];
    const pens = penaltiesByPlayer.get(player.id) ?? [];
    const strokes = scores.reduce((sum, s) => sum + s.strokes, 0);
    const penalties = pens.filter((p) => p.strokes > 0).reduce((sum, p) => sum + p.strokes, 0);
    const bonuses = -pens.filter((p) => p.strokes < 0).reduce((sum, p) => sum + p.strokes, 0);
    const total = strokes + penalties - bonuses;
    return {
      player,
      team: player.team_id ? (teamsById.get(player.team_id) ?? null) : null,
      strokes,
      penalties,
      bonuses,
      total,
      holesPlayed: scores.filter((s) => s.strokes !== NOT_PLAYING).length,
      rank: null,
      byBar: Object.fromEntries(scores.map((s) => [s.bar_id, s.strokes])),
    };
  });
  rank(players, (p) => p.player.name, hasResult);

  // A bar counts once everyone in a team has an entry and at least one person played it.
  // Otherwise a team would lead just because its scores are still missing.
  const scoreAt = new Map(snap.scores.map((s) => [`${s.bar_id}:${s.player_id}`, s.strokes]));
  const inTeam = snap.players.filter((p) => p.team_id && teamsById.has(p.team_id));
  const playedAt = (barId: string, list: PlayerRow[]) =>
    list.map((p) => scoreAt.get(`${barId}:${p.id}`) ?? NOT_PLAYING).filter((n) => n !== NOT_PLAYING);
  const counted = new Set(
    missingByBar(snap)
      .filter((o) => o.missing.length === 0 && playedAt(o.bar.id, inTeam).length > 0)
      .map((o) => o.bar.id),
  );
  const average = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
  const lastCounted = snap.bars.findLastIndex((b) => counted.has(b.id));
  const teamOf = new Map(inTeam.map((p) => [p.id, p.team_id]));

  const teams: TeamStanding[] = snap.teams.map((team) => {
    const members = players.filter((p) => p.player.team_id === team.id);
    const roster = members.map((m) => m.player);
    const perBar = snap.bars.map((bar) => {
      if (!counted.has(bar.id) || roster.length === 0) return 0;
      const own = playedAt(bar.id, roster);
      // Nobody of this team played here: use everyone's average, so sitting out is neither good nor bad.
      return average(own.length ? own : playedAt(bar.id, inTeam));
    });
    // Penalties are shared by the whole team, so one penalty weighs the same as one sip.
    const loose: number[] = [];
    for (const p of snap.penaltyLog) {
      if ((p.team_id ?? teamOf.get(p.player_id ?? "")) !== team.id || roster.length === 0) continue;
      const i = snap.bars.findIndex((b) => b.id === p.bar_id);
      if (i >= 0 && i <= lastCounted) perBar[i] += p.strokes / roster.length;
      else loose.push(p.strokes / roster.length);
    }
    // Penalties without a bar, or at a bar that doesn't count yet, show up at the last counted bar.
    const extra = loose.reduce((sum, n) => sum + n, 0);
    if (lastCounted >= 0) perBar[lastCounted] += extra;
    const drunk = [...counted].flatMap((barId) => playedAt(barId, roster)).reduce((sum, n) => sum + n, 0);
    const adjustment = teamAdjustments.get(team.id) ?? 0;
    let running = 0;
    const cumulative = perBar.map((n) => round2((running += n)));
    return {
      team,
      members,
      sips: drunk + members.reduce((sum, m) => sum + m.penalties - m.bonuses, 0) + adjustment,
      teamAdjustment: adjustment,
      total: round2(running + (lastCounted >= 0 ? 0 : extra)),
      cumulative,
      rank: null,
    };
  });
  rank(teams, (t) => t.team.name, (t) => counted.size > 0 && t.members.length > 0);

  return { players, teams, countedBars: snap.bars.filter((b) => counted.has(b.id)).map((b) => b.id) };
}

export function formatScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
}

export function formatRank(rank: number | null, tied: boolean): string {
  if (rank === null) return "–";
  return tied ? `T${rank}` : String(rank);
}

export function isTied<T extends { rank: number | null }>(list: T[], item: T): boolean {
  return item.rank !== null && list.filter((x) => x.rank === item.rank).length > 1;
}
