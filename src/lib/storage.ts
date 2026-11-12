// Per-device persistence. Every access is wrapped: storage can be unavailable
// (private mode, blocked site data) and the app must still work.

import type { EventSnapshot } from "./types";

const ADMIN_KEY = "pubgolf.admin.v1"; // { [eventId]: AdminSession }
const CHARACTER_KEY = "pubgolf.character.v1"; // chosen character name, per device
const LAST_EVENT_KEY = "pubgolf.lastEvent.v1"; // join code
const SNAPSHOT_PREFIX = "pubgolf.snapshot.v1."; // + join code

export interface AdminSession {
  eventId: string;
  joinCode: string;
  token: string;
  name?: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore: storage full or unavailable
  }
}

export function getAdminSessions(): Record<string, AdminSession> {
  return read<Record<string, AdminSession>>(ADMIN_KEY, {});
}

export function getAdminSessionByCode(joinCode: string): AdminSession | null {
  return Object.values(getAdminSessions()).find((s) => s.joinCode === joinCode.toUpperCase()) ?? null;
}

export function saveAdminSession(session: AdminSession): void {
  write(ADMIN_KEY, { ...getAdminSessions(), [session.eventId]: session });
  setLastEvent(session.joinCode);
}

export function removeAdminSession(eventId: string): void {
  const all = getAdminSessions();
  delete all[eventId];
  write(ADMIN_KEY, all);
}

/** The character (player name) chosen on this device. Kept across events. */
export function getCharacter(): string | null {
  return read<string | null>(CHARACTER_KEY, null);
}

export function setCharacter(name: string | null): void {
  if (name) write(CHARACTER_KEY, name);
  else {
    try {
      window.localStorage.removeItem(CHARACTER_KEY);
    } catch {
      // ignore
    }
  }
}

export function getLastEvent(): string | null {
  return read<string | null>(LAST_EVENT_KEY, null);
}

export function setLastEvent(joinCode: string): void {
  write(LAST_EVENT_KEY, joinCode.toUpperCase());
}

export function getCachedSnapshot(joinCode: string): { snapshot: EventSnapshot; savedAt: number } | null {
  return read(SNAPSHOT_PREFIX + joinCode.toUpperCase(), null);
}

export function cacheSnapshot(joinCode: string, snapshot: EventSnapshot): void {
  write(SNAPSHOT_PREFIX + joinCode.toUpperCase(), { snapshot, savedAt: Date.now() });
}

export function adminLink(origin: string, token: string): string {
  return `${origin}/admin?token=${encodeURIComponent(token)}`;
}
