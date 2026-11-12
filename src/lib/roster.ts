// Preconfigured players. Every new event starts with exactly these characters;
// the admin can still add more. To add a photo later, drop a square image into
// public/avatars/ and set `image`, e.g. image: "/avatars/felix.jpg".

export interface RosterEntry {
  name: string;
  image?: string;
}

export const ROSTER: RosterEntry[] = [
  { name: "Felix" },
  { name: "Kreuzer" },
  { name: "Alanay" },
  { name: "Ben" },
  { name: "Peter" },
  { name: "Konip" },
  { name: "Philipp" },
  { name: "Ninian" },
  { name: "Louis" },
  { name: "Max" },
];

const byName = new Map(ROSTER.map((r) => [r.name.toLowerCase(), r]));

/** Photo for a player name, if one is configured. */
export function rosterImage(name: string): string | undefined {
  return byName.get(name.trim().toLowerCase())?.image;
}
