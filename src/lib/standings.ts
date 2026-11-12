// Leaderboard derivation. Standings are never stored; they are always
// recomputed from scores + penalty_log + bars (SPEC "Scoring").

import type { BarRow, EventSnapshot, PenaltyLogRow, PlayerRow, ScoreRow, TeamRow } from "./types";

export interface PlayerStanding {
  player: PlayerRow;
  team: TeamRow | null;
  /** Sum of strokes over all bars with a score. */
  strokes: number;
  /** Sum of positive penalty strokes. */
  penalties: number;
  /** Sum of bonus strokes as a positive number. */
  bonuses: number;
  total: number;
  /** Par of the bars this player has a score for. */
  parPlayed: number;
  toPar: number;
  holesPlayed: number;
  /** Competition rank (1, 2, 2, 4); null until the player has any result. */
  rank: number | null;
  byBar: Record<string, number>;
}

export interface TeamStanding {
  team: TeamRow;
  members: PlayerStanding[];
  /** Average member total plus team penalties/bonuses (SPEC A4). */
  total: number;
  toPar: number;
  teamAdjustment: number;
  holesPlayed: number;
  rank: number | null;
}

export interface Standings {
  players: PlayerStanding[];
  teams: TeamStanding[];
}

type Rankable = { toPar: number; total: number; rank: number | null };

function hasResult(s: { holesPlayed: number; penalties?: number; bonuses?: number; teamAdjustment?: number }) {
  return s.holesPlayed > 0 || !!s.penalties || !!s.bonuses || !!s.teamAdjustment;
}

/** Sorts in place: ranked entries by toPar, total, then name; unranked last. Assigns competition ranks. */
function rank<T extends Rankable>(items: T[], name: (t: T) => string, ranked: (t: T) => boolean): T[] {
  items.sort((a, b) => {
    const ra = ranked(a);
    const rb = ranked(b);
    if (ra !== rb) return ra ? -1 : 1;
    if (ra && rb) {
      if (a.toPar !== b.toPar) return a.toPar - b.toPar;
      if (a.total !== b.total) return a.total - b.total;
    }
    return name(a).localeCompare(name(b), "de");
  });
  let prev: T | null = null;
  items.forEach((item, i) => {
    if (!ranked(item)) {
      item.rank = null;
      return;
    }
    item.rank = prev && prev.toPar === item.toPar && prev.total === item.total ? prev.rank : i + 1;
    prev = item;
  });
  return items;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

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
    const parPlayed = scores.reduce((sum, s) => sum + (barsById.get(s.bar_id)?.par ?? 0), 0);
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
      parPlayed,
      toPar: total - parPlayed,
      holesPlayed: scores.length,
      rank: null,
      byBar: Object.fromEntries(scores.map((s) => [s.bar_id, s.strokes])),
    };
  });
  rank(players, (p) => p.player.name, hasResult);

  const teams: TeamStanding[] = snap.teams.map((team) => {
    const members = players.filter((p) => p.player.team_id === team.id);
    const adj = teamAdjustments.get(team.id) ?? 0;
    const n = members.length || 1;
    const avgTotal = members.reduce((s, m) => s + m.total, 0) / n;
    const avgToPar = members.reduce((s, m) => s + m.toPar, 0) / n;
    return {
      team,
      members,
      teamAdjustment: adj,
      total: round1(avgTotal + adj),
      toPar: round1(avgToPar + adj),
      holesPlayed: Math.max(0, ...members.map((m) => m.holesPlayed)),
      rank: null,
    };
  });
  rank(teams, (t) => t.team.name, (t) => t.members.some(hasResult) || t.teamAdjustment !== 0);

  return { players, teams };
}

const MINUS = "−";

/** "+3", "−1", "±0"; teams may have one decimal ("+1,5"). */
export function formatToPar(n: number): string {
  const abs = Math.abs(n);
  const str = Number.isInteger(abs) ? String(abs) : abs.toLocaleString("de-DE", { maximumFractionDigits: 1 });
  if (n > 0) return `+${str}`;
  if (n < 0) return `${MINUS}${str}`;
  return "±0";
}

export function formatScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toLocaleString("de-DE", { maximumFractionDigits: 1 });
}

export function formatRank(rank: number | null, tied: boolean): string {
  if (rank === null) return "–";
  return tied ? `T${rank}` : String(rank);
}

export function isTied<T extends { rank: number | null }>(list: T[], item: T): boolean {
  return item.rank !== null && list.filter((x) => x.rank === item.rank).length > 1;
}

/** Golf name for a single hole result. */
export function holeLabel(strokes: number, par: number): string {
  if (strokes === 1) return "Hole-in-One";
  const d = strokes - par;
  if (d <= -3) return "Albatross";
  if (d === -2) return "Eagle";
  if (d === -1) return "Birdie";
  if (d === 0) return "Par";
  if (d === 1) return "Bogey";
  if (d === 2) return "Double Bogey";
  return `+${d}`;
}
