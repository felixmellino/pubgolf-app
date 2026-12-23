import { describe, expect, it } from "vitest";
import { computeAwards } from "@/lib/awards";
import type { BarRow, PenaltyLogRow, PlayerRow, ScoreRow } from "@/lib/types";

const bar = (id: string, par: number): BarRow =>
  ({ id, event_id: "e", par, position: 1, name: id.toUpperCase(), address: "", maps_url: "", drink: "", note: "", lat: null, lng: null, created_at: "" });
const player = (id: string): PlayerRow => ({ id, event_id: "e", team_id: null, name: id, emoji: "", claimed_at: null, photo_version: 0, created_at: "" });
const score = (player_id: string, bar_id: string, strokes: number): ScoreRow =>
  ({ id: `${player_id}${bar_id}`, event_id: "e", player_id, bar_id, strokes, updated_at: "" });
const pen = (player_id: string, strokes: number): PenaltyLogRow => ({
  id: Math.random().toString(),
  event_id: "e",
  penalty_type_id: null,
  player_id,
  team_id: null,
  bar_id: null,
  label: "x",
  strokes,
  note: "",
  created_at: "",
});

describe("computeAwards", () => {
  const snap = {
    bars: [bar("b1", 3), bar("b2", 2)],
    players: [player("anna"), player("ben"), player("cem")],
    scores: [score("anna", "b1", 1), score("ben", "b1", 3), score("cem", "b1", 4), score("anna", "b2", 3), score("ben", "b2", 2), score("cem", "b2", 4)],
    penaltyLog: [pen("cem", 1), pen("cem", 1), pen("ben", 1), pen("anna", -1)],
  };
  const awards = Object.fromEntries(computeAwards(snap).map((a) => [a.key, a]));

  it("finds the fastest single hole", () => {
    expect(awards["best-hole"]).toMatchObject({ names: ["anna"], value: "1 sip" });
    expect(awards["best-hole"].detail).toContain("B1");
  });

  it("counts penalties and bonuses per player", () => {
    expect(awards["most-penalties"]).toMatchObject({ names: ["cem"], value: "2×" });
    expect(awards["most-bonuses"]).toMatchObject({ names: ["anna"], value: "1×" });
  });

  it("shares awards on ties and finds the toughest bar", () => {
    expect(awards.steadiest).toBeUndefined();
    expect(awards["toughest-bar"]).toMatchObject({ names: ["B2"], value: "Ø 3" });
    expect(awards.total).toMatchObject({ value: "17" });
  });

  it("ignores bars a player didn't play", () => {
    const res = Object.fromEntries(computeAwards({ ...snap, scores: [...snap.scores.slice(1), score("anna", "b1", 0)] }).map((a) => [a.key, a]));
    expect(res["best-hole"]).toMatchObject({ value: "2 sips", names: ["ben"] });
  });

  it("returns nothing for an event without results", () => {
    expect(computeAwards({ bars: [], players: [], scores: [], penaltyLog: [] })).toEqual([]);
  });
});
