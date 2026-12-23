// End-of-event statistics for the ceremony screen. Derived, never stored.

import { NOT_PLAYING } from "./standings";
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
  const scores = snap.scores.filter((s) => s.strokes !== NOT_PLAYING && bars.has(s.bar_id) && players.has(s.player_id));
  const awards: Award[] = [];
  const nameOf = (id: string) => players.get(id)?.name ?? "?";
  const unique = (ids: string[]) => [...new Set(ids)].map(nameOf);

  // Fewest sips on a single hole.
  const best = leaders(scores, (s) => s.strokes, "min");
  if (best.length) {
    const s = best[0];
    const bar = bars.get(s.bar_id)!;
    awards.push({
      key: "best-hole",
      title: "Fastest hole",
      names: unique(best.map((b) => b.player_id)),
      value: `${s.strokes} sip${s.strokes === 1 ? "" : "s"}`,
      detail: best.length === 1 ? `at ${bar.name}` : `achieved ${best.length}×`,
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
    awards.push({ key: "most-penalties", title: "Most penalties", names: unique(pens.map(([id]) => id)), value: `${pens[0][1]}×` });
  }

  const bonus = leaders(countBy((n) => n < 0), ([, n]) => n, "max");
  if (bonus.length) {
    awards.push({ key: "most-bonuses", title: "Most bonuses", names: unique(bonus.map(([id]) => id)), value: `${bonus[0][1]}×` });
  }

  // Toughest bar: highest average sips.
  const perBar = [...bars.values()]
    .map((bar) => {
      const list = scores.filter((s) => s.bar_id === bar.id);
      return { bar, n: list.length, avg: list.length ? list.reduce((sum, s) => sum + s.strokes, 0) / list.length : 0 };
    })
    .filter((b) => b.n > 0);
  const tough = leaders(perBar, (b) => b.avg, "max");
  if (tough.length) {
    awards.push({
      key: "toughest-bar",
      title: "Toughest bar",
      names: tough.map((t) => t.bar.name),
      value: `Ø ${tough[0].avg.toLocaleString("en-GB", { maximumFractionDigits: 1 })}`,
      detail: "sips per player",
    });
  }

  const total = scores.reduce((sum, s) => sum + s.strokes, 0);
  if (total > 0) {
    awards.push({ key: "total", title: "Total sips", names: [], value: String(total), detail: `${scores.length} holes played` });
  }

  return awards;
}
