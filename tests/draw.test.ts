import { describe, expect, it } from "vitest";
import { nextTeamName, openTeam, teamsToCome } from "@/lib/draw";

const on = (...ids: (string | null)[]) => ids.map((team_id) => ({ team_id }));
const T = (...ids: string[]) => ids.map((id) => ({ id }));

describe("team draw", () => {
  it("fills teams in order", () => {
    expect(openTeam(T("a", "b"), on("a", "a", "b"), 2)?.id).toBe("b");
    expect(openTeam(T("a"), on("a", "a", null, null), 2)).toBeNull();
    expect(openTeam(T("a"), on("a", "a", null), 2)?.id).toBe("a");
  });

  it("knows how many teams are still to come", () => {
    expect(teamsToCome([], on(...Array(10).fill(null)), 2)).toBe(5);
    expect(teamsToCome(T("a"), on("a", ...Array(9).fill(null)), 2)).toBe(4);
    expect(teamsToCome([], on(null, null, null, null, null), 2)).toBe(2);
    expect(teamsToCome(T("a"), on("a", "a", null), 2)).toBe(0);
    expect(teamsToCome(T("a"), on("a", "a"), 2)).toBe(0);
  });

  it("handles other sizes: ten people in fours make 4, 4 and 2; in threes 3, 3 and 4", () => {
    const ten = on(...Array(10).fill(null));
    expect(teamsToCome([], ten, 4)).toBe(3);
    expect(teamsToCome([], ten, 3)).toBe(3);
    expect(teamsToCome([], ten, 5)).toBe(2);
  });

  it("skips names already taken", () => {
    expect(nextTeamName(["team 1", "Birdies"])).toBe("Team 2");
  });
});
