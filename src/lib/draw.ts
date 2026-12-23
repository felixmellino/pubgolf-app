// The team draw: names come off a wheel one by one and fill teams of two in order.

export const TEAM_SIZE = 2;

interface Member {
  team_id: string | null;
}

/** First team that still has a free place, or null. */
export function openTeam<T extends { id: string }>(teams: T[], players: Member[]): T | null {
  return teams.find((t) => players.filter((p) => p.team_id === t.id).length < TEAM_SIZE) ?? null;
}

/** Teams the draw will still create. With an odd number the last name joins the last team. */
export function teamsToCome(teams: { id: string }[], players: Member[]): number {
  const undrawn = players.filter((p) => !p.team_id).length;
  if (undrawn === 0) return 0;
  if (teams.length === 0) return Math.max(1, Math.floor(undrawn / TEAM_SIZE));
  const places = teams.reduce((n, t) => n + Math.max(0, TEAM_SIZE - players.filter((p) => p.team_id === t.id).length), 0);
  return Math.max(0, Math.floor((undrawn - places) / TEAM_SIZE));
}

/** "Team 1", "Team 2", … skipping names already taken. */
export function nextTeamName(names: string[]): string {
  const taken = new Set(names.map((n) => n.trim().toLowerCase()));
  let n = 1;
  while (taken.has(`team ${n}`)) n++;
  return `Team ${n}`;
}
