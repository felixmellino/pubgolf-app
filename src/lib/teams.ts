// Team colors: a fixed categorical order, validated for color-vision deficiency
// on white (dataviz palette validator). Assign in this order, never cycle new hues.
// Several of these are below 3:1 contrast on white, so color is always paired
// with a visible team name or initials, never used alone.

export const TEAM_COLORS = ["blue", "orange", "aqua", "yellow", "magenta", "violet"] as const;
export type TeamColor = (typeof TEAM_COLORS)[number];

export const TEAM_HEX: Record<TeamColor, string> = {
  blue: "#2a78d6",
  orange: "#eb6834",
  aqua: "#1baf7a",
  yellow: "#eda100",
  magenta: "#e87ba4",
  violet: "#6250d6",
};

export const TEAM_COLOR_LABEL: Record<TeamColor, string> = {
  blue: "Blue",
  orange: "Orange",
  aqua: "Green",
  yellow: "Yellow",
  magenta: "Pink",
  violet: "Purple",
};

export function teamHex(color: string | null | undefined): string {
  return TEAM_HEX[(color as TeamColor) ?? "blue"] ?? TEAM_HEX.blue;
}

/** First palette color not used yet (falls back to fixed order). */
export function nextTeamColor(used: string[]): TeamColor {
  return TEAM_COLORS.find((c) => !used.includes(c)) ?? TEAM_COLORS[used.length % TEAM_COLORS.length];
}
