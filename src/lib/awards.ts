// End-of-event statistics for the ceremony screen. Derived, never stored.

import { holeLabel } from "./standings";
import type { BarRow, EventSnapshot, PlayerRow } from "./types";

export interface Award {
  key: string;
  title: string;
  /** Winner(s); ties share the award. */
  names: string[];
  value: string;
  detail?: string;
}

function leaders<T>(items: T[], score: (t: T) => number, mode: "min" | "max"): T[] {
  if (items.length === 0) return [];
  const best = mode === "min" ? Math.min(...items.map(score)) : Math.max(...items.map(score));
  return items.filter((i) => score(i) === best);
}

export function computeAwards(snap: Pick<EventSnapshot, "players" | "bars" | "scores" | "penaltyLog">): Award[] {
  const players = new Map<string, PlayerRow>(snap.players.map((p) => [p.id, p]));
  const bars = new Map<string, BarRow>(snap.bars.map((b) => [b.id, b]));
  const scores = snap.scores.filter((s) => bars.has(s.bar_id) && players.has(s.player_id));
  const awards: Award[] = [];
  const nameOf = (id: string) => players.get(id)?.name ?? "?";
  const unique = (ids: string[]) => [...new Set(ids)].map(nameOf);

  // Best single hole relative to par.
  const best = leaders(scores, (s) => s.strokes - bars.get(s.bar_id)!.par, "min");
  if (best.length) {
    const s = best[0];
    const bar = bars.get(s.bar_id)!;
    awards.push({
      key: "best-hole",
      title: "Bestes Loch",
      names: unique(best.map((b) => b.player_id)),
      value: holeLabel(s.strokes, bar.par),
      detail: best.length === 1 ? `${s.strokes} Schlag${s.strokes === 1 ? "" : "e"} bei ${bar.name} (Par ${bar.par})` : `${best.length}× geschafft`,
    });
  }

  const countBy = (pred: (strokes: number) => boolean) => {
    const counts = new Map<string, number>();
    for (const p of snap.penaltyLog) {
      if (p.player_id && players.has(p.player_id) && pred(p.strokes)) counts.set(p.player_id, (counts.get(p.player_id) ?? 0) + 1);
    }
    return [...counts.entries()];
  };

  const pens = leaders(countBy((n) => n > 0), ([, n]) => n, "max");
  if (pens.length) {
    awards.push({ key: "most-penalties", title: "Meiste Strafen", names: unique(pens.map(([id]) => id)), value: `${pens[0][1]}×` });
  }

  const bonus = leaders(countBy((n) => n < 0), ([, n]) => n, "max");
  if (bonus.length) {
    awards.push({ key: "most-bonuses", title: "Meiste Boni", names: unique(bonus.map(([id]) => id)), value: `${bonus[0][1]}×` });
  }

  // Most holes at or under par.
  const parCounts = new Map<string, number>();
  for (const s of scores) {
    if (s.strokes <= bars.get(s.bar_id)!.par) parCounts.set(s.player_id, (parCounts.get(s.player_id) ?? 0) + 1);
  }
  const steady = leaders([...parCounts.entries()], ([, n]) => n, "max");
  if (steady.length) {
    awards.push({ key: "steadiest", title: "Konstanteste:r", names: unique(steady.map(([id]) => id)), value: `${steady[0][1]}×`, detail: "Par oder besser" });
  }

  // Toughest bar: highest average over par.
  const perBar = [...bars.values()]
    .map((bar) => {
      const list = scores.filter((s) => s.bar_id === bar.id);
      return { bar, n: list.length, avg: list.length ? list.reduce((sum, s) => sum + s.strokes - bar.par, 0) / list.length : 0 };
    })
    .filter((b) => b.n > 0);
  const tough = leaders(perBar, (b) => b.avg, "max");
  if (tough.length && tough[0].avg > 0) {
    awards.push({
      key: "toughest-bar",
      title: "Härteste Bar",
      names: tough.map((t) => t.bar.name),
      value: `Ø +${tough[0].avg.toLocaleString("de-DE", { maximumFractionDigits: 1 })}`,
      detail: "über Par",
    });
  }

  const total = scores.reduce((sum, s) => sum + s.strokes, 0);
  if (total > 0) {
    awards.push({ key: "total", title: "Schlucke gesamt", names: [], value: String(total), detail: `${scores.length} gespielte Löcher` });
  }

  return awards;
}
