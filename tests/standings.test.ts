import { describe, expect, it } from "vitest";
import { computeStandings } from "@/lib/standings";
import type { BarRow, PenaltyLogRow, PlayerRow, ScoreRow, TeamRow } from "@/lib/types";

const E = "e";
const bar = (id: string, par: number, position: number): BarRow =>
  ({ id, event_id: E, par, position, name: id, address: "", maps_url: "", drink: "", note: "", lat: null, lng: null, created_at: "" });
const team = (id: string): TeamRow => ({ id, event_id: E, name: id, color: "blue", sort_order: 0, created_at: "" });
const player = (id: string, team_id: string | null = null): PlayerRow =>
  ({ id, event_id: E, team_id, name: id, emoji: "", claimed_at: null, photo_version: 0, created_at: "" });
const score = (player_id: string, bar_id: string, strokes: number): ScoreRow =>
  ({ id: `${player_id}-${bar_id}`, event_id: E, player_id, bar_id, strokes, updated_at: "" });
const pen = (strokes: number, target: { player_id?: string; team_id?: string }): PenaltyLogRow => ({
  id: Math.random().toString(),
  event_id: E,
  penalty_type_id: null,
  player_id: target.player_id ?? null,
  team_id: target.team_id ?? null,
  bar_id: null,
  label: "x",
  strokes,
  note: "",
  created_at: "",
});

const bars = [bar("b1", 3, 1), bar("b2", 2, 2)];

describe("computeStandings", () => {
  it("sums sips + penalties − bonuses; fewest sips ranks first", () => {
    const { players } = computeStandings({
      bars,
      teams: [],
      players: [player("anna"), player("ben")],
      scores: [score("anna", "b1", 2), score("anna", "b2", 2), score("ben", "b1", 4)],
      penaltyLog: [pen(1, { player_id: "anna" }), pen(-1, { player_id: "anna" }), pen(2, { player_id: "ben" })],
    });
    const anna = players.find((p) => p.player.id === "anna")!;
    expect(anna).toMatchObject({ strokes: 4, penalties: 1, bonuses: 1, total: 4, holesPlayed: 2 });
    const ben = players.find((p) => p.player.id === "ben")!;
    expect(ben).toMatchObject({ total: 6, holesPlayed: 1 });
    expect(players.map((p) => [p.player.id, p.rank])).toEqual([["anna", 1], ["ben", 2]]);
  });

  it("ranks lowest first with shared ranks for ties; players without results are unranked and last", () => {
    const { players } = computeStandings({
      bars,
      teams: [],
      players: [player("c"), player("a"), player("b"), player("idle")],
      scores: [score("a", "b1", 3), score("b", "b1", 3), score("c", "b1", 5)],
      penaltyLog: [],
    });
    expect(players.map((p) => [p.player.id, p.rank])).toEqual([["a", 1], ["b", 1], ["c", 3], ["idle", null]]);
  });

  it("sums team members' sips and adds team penalties", () => {
    const { teams } = computeStandings({
      bars,
      teams: [team("t1"), team("t2")],
      players: [player("a", "t1"), player("b", "t1"), player("c", "t2")],
      scores: [score("a", "b1", 2), score("b", "b1", 3), score("c", "b1", 3)],
      penaltyLog: [pen(1, { team_id: "t2" })],
    });
    const t1 = teams.find((t) => t.team.id === "t1")!;
    const t2 = teams.find((t) => t.team.id === "t2")!;
    expect(t2).toMatchObject({ total: 4, teamAdjustment: 1, rank: 1 });
    expect(t1).toMatchObject({ total: 5, rank: 2 });
  });

  it("ignores scores of deleted bars", () => {
    const { players } = computeStandings({
      bars: [bars[0]],
      teams: [],
      players: [player("a")],
      scores: [score("a", "b1", 3), score("a", "gone", 9)],
      penaltyLog: [],
    });
    expect(players[0]).toMatchObject({ total: 3, holesPlayed: 1 });
  });
});
