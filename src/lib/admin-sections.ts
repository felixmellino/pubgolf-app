// Sub-pages of Settings, addressed as /admin?s=… so the back button and links work.

export const SECTION_TITLE = { players: "Teams", bars: "Edit route", rules: "Edit penalties", log: "Log" } as const;
export type AdminSection = keyof typeof SECTION_TITLE;

export function adminSection(value: string | null): AdminSection | null {
  return value !== null && Object.hasOwn(SECTION_TITLE, value) ? (value as AdminSection) : null;
}
