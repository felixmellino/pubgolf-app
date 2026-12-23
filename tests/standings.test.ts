import { describe, expect, it } from "vitest";
import { computeStandings, openBars } from "@/lib/standings";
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

  it("ranks teams by average sips per player, so bigger teams aren't at a disadvantage", () => {
    const { teams } = computeStandings({
      bars,
      teams: [team("big"), team("small")],
      players: [player("a", "big"), player("b", "big"), player("c", "big"), player("d", "small"), player("e", "small")],
      scores: [score("a", "b1", 2), score("b", "b1", 2), score("c", "b1", 3), score("d", "b1", 3), score("e", "b1", 3)],
      penaltyLog: [],
    });
    expect(teams.map((t) => [t.team.id, t.total, t.rank])).toEqual([["big", 2.33, 1], ["small", 3, 2]]);
    expect(teams.map((t) => t.sips)).toEqual([7, 6]);
  });

  it("shares player and team penalties across the team", () => {
    const { teams } = computeStandings({
      bars,
      teams: [team("t1"), team("t2")],
      players: [player("a", "t1"), player("b", "t1"), player("c", "t2"), player("d", "t2")],
      scores: [score("a", "b1", 3), score("b", "b1", 3), score("c", "b1", 3), score("d", "b1", 3)],
      penaltyLog: [pen(1, { player_id: "a" }), pen(1, { team_id: "t1" }), pen(1, { team_id: "t2" })],
    });
    expect(teams.map((t) => [t.team.id, t.total])).toEqual([["t2", 3.5], ["t1", 4]]);
    expect(teams.map((t) => t.sips)).toEqual([7, 8]);
  });

  describe("incomplete bars", () => {
    const snap = {
      bars,
      teams: [team("t1"), team("t2")],
      players: [player("a", "t1"), player("b", "t2"), player("free")],
      scores: [score("a", "b1", 4), score("b", "b1", 5), score("a", "b2", 6)],
      penaltyLog: [],
    };

    it("don't count, so a team can't lead because its scores are missing", () => {
      const res = computeStandings(snap);
      expect(res.countedBars).toEqual(["b1"]);
      expect(res.teams.map((t) => [t.team.id, t.total, t.rank])).toEqual([["t1", 4, 1], ["t2", 5, 2]]);
      expect(res.teams.map((t) => t.sips)).toEqual([4, 5]);
      expect(res.teams[0].cumulative).toEqual([4, 4]);
    });

    it("are reported with who is missing; players without a team never block", () => {
      expect(openBars(snap, "b2").map((o) => [o.hole, o.missing.map((p) => p.id)])).toEqual([[2, ["b"]]]);
      // A bar that was reached without any scores is reported, a future one is not.
      expect(openBars({ ...snap, scores: [] }, "b1").map((o) => o.hole)).toEqual([1]);
    });

    it("aren't reported for future bars just because someone is out for the night", () => {
      const scores = [score("a", "b1", 4), score("b", "b1", 0), score("b", "b2", 0)];
      expect(openBars({ ...snap, scores }, "b1")).toEqual([]);
    });

    it("leave teams unranked until a bar is complete", () => {
      const res = computeStandings({ ...snap, scores: [score("a", "b1", 4)] });
      expect(res.teams.map((t) => t.rank)).toEqual([null, null]);
    });
  });

  it("leaves players who aren't playing out of the average", () => {
    const { teams, players, countedBars } = computeStandings({
      bars: [bars[0]],
      teams: [team("t1"), team("t2")],
      players: [player("a", "t1"), player("gone", "t1"), player("c", "t2")],
      scores: [score("a", "b1", 4), score("gone", "b1", 0), score("c", "b1", 3)],
      penaltyLog: [],
    });
    expect(countedBars).toEqual(["b1"]);
    expect(teams.map((t) => [t.team.id, t.total])).toEqual([["t2", 3], ["t1", 4]]);
    expect(players.find((p) => p.player.id === "gone")).toMatchObject({ holesPlayed: 0, rank: null });
  });

  it("gives a team that sat out a bar everyone's average there", () => {
    const { teams } = computeStandings({
      bars: [bars[0]],
      teams: [team("t1"), team("t2")],
      players: [player("a", "t1"), player("b", "t2")],
      scores: [score("a", "b1", 4), score("b", "b1", 0)],
      penaltyLog: [],
    });
    expect(teams.map((t) => t.total)).toEqual([4, 4]);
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
