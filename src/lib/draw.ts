// The team draw: names come off a wheel one by one and fill the teams in order.
// It is only a starting point: teams, members and size stay editable afterwards.

export const DEFAULT_TEAM_SIZE = 2;
export const MAX_TEAM_SIZE = 10;

interface Member {
  team_id: string | null;
}

const count = (teamId: string, players: Member[]) => players.filter((p) => p.team_id === teamId).length;

/** Team the next name joins, or null if a new one is needed. A single leftover never ends up alone. */
export function openTeam<T extends { id: string }>(teams: T[], players: Member[], size: number): T | null {
  const open = teams.find((t) => count(t.id, players) < size);
  if (open) return open;
  const undrawn = players.filter((p) => !p.team_id).length;
  return undrawn === 1 ? (teams.at(-1) ?? null) : null;
}

/** Teams the draw will still create; a rest of two or more becomes a smaller team. */
export function teamsToCome(teams: { id: string }[], players: Member[], size: number): number {
  const undrawn = players.filter((p) => !p.team_id).length;
  const places = teams.reduce((n, t) => n + Math.max(0, size - count(t.id, players)), 0);
  const rest = undrawn - places;
  if (rest <= 0) return 0;
  if (rest === 1) return teams.length === 0 ? 1 : 0;
  return Math.floor(rest / size) + (rest % size >= 2 ? 1 : 0);
}

/** Size of the biggest team so far, for screens that don't know what the admin has set. */
export function currentTeamSize(teams: { id: string }[], players: Member[]): number {
  return Math.min(MAX_TEAM_SIZE, Math.max(DEFAULT_TEAM_SIZE, ...teams.map((t) => count(t.id, players))));
}

/** "Team 1", "Team 2", … skipping names already taken. */
export function nextTeamName(names: string[]): string {
  const taken = new Set(names.map((n) => n.trim().toLowerCase()));
  let n = 1;
  while (taken.has(`team ${n}`)) n++;
  return `Team ${n}`;
}
