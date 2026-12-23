import { describe, expect, it } from "vitest";
import { nextTeamName, openTeam, teamsToCome } from "@/lib/draw";

const on = (...ids: (string | null)[]) => ids.map((team_id) => ({ team_id }));
const T = (...ids: string[]) => ids.map((id) => ({ id }));

describe("team draw", () => {
  it("fills teams in order", () => {
    expect(openTeam(T("a", "b"), on("a", "a", "b"))?.id).toBe("b");
    expect(openTeam(T("a"), on("a", "a", null))).toBeNull();
  });

  it("knows how many teams are still to come", () => {
    expect(teamsToCome([], on(...Array(10).fill(null)))).toBe(5);
    expect(teamsToCome(T("a"), on("a", ...Array(9).fill(null)))).toBe(4);
    expect(teamsToCome([], on(null, null, null, null, null))).toBe(2);
    expect(teamsToCome(T("a"), on("a", "a", null))).toBe(0);
    expect(teamsToCome(T("a"), on("a", "a"))).toBe(0);
  });

  it("skips names already taken", () => {
    expect(nextTeamName(["team 1", "Birdies"])).toBe("Team 2");
  });
});
