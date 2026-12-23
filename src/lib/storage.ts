// Per-device persistence. Every access is wrapped: storage can be unavailable
// (private mode, blocked site data) and the app must still work.

import type { EventSnapshot } from "./types";

const ADMIN_KEY = "pubgolf.admin.v1"; // { [eventId]: AdminSession }
const CHARACTER_KEY = "pubgolf.character.v1"; // chosen character name, per device (auto-pick in later events)
const DEVICE_KEY = "pubgolf.device.v1"; // random device secret; the server only stores its hash
const CLAIMS_KEY = "pubgolf.claims.v1"; // { [eventId]: playerId } characters this device has claimed
const WATCH_KEY = "pubgolf.watching.v1"; // { [eventId]: true } events this device only watches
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

/** Random secret identifying this device for character claims. Created on first use. */
export function getDeviceToken(): string {
  let token = read<string | null>(DEVICE_KEY, null);
  if (!token) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    write(DEVICE_KEY, token);
  }
  return token;
}

export function getClaim(eventId: string): string | null {
  return read<Record<string, string>>(CLAIMS_KEY, {})[eventId] ?? null;
}

export function setClaim(eventId: string, playerId: string | null): void {
  const all = read<Record<string, string>>(CLAIMS_KEY, {});
  if (playerId) all[eventId] = playerId;
  else delete all[eventId];
  write(CLAIMS_KEY, all);
}

/** "Just watching": this device follows the event without picking a character. */
export function isWatching(eventId: string): boolean {
  return read<Record<string, boolean>>(WATCH_KEY, {})[eventId] === true;
}

export function storeWatching(eventId: string, watching: boolean): void {
  const all = read<Record<string, boolean>>(WATCH_KEY, {});
  if (watching) all[eventId] = true;
  else delete all[eventId];
  write(WATCH_KEY, all);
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

/** Forget everything this device stored about an event (after it was deleted). */
export function forgetEvent(joinCode: string): void {
  const code = joinCode.toUpperCase();
  if (getLastEvent() === code) {
    try {
      window.localStorage.removeItem(LAST_EVENT_KEY);
    } catch {
      // ignore
    }
  }
  const session = getAdminSessionByCode(code);
  if (session) removeAdminSession(session.eventId);
  try {
    window.localStorage.removeItem(SNAPSHOT_PREFIX + code);
  } catch {
    // ignore
  }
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

/** Extracts the token from a pasted admin link (or a bare token). */
export function tokenFromInput(input: string): string | null {
  const text = input.trim();
  const fromLink = /[?&]token=([^&#\s]+)/.exec(text)?.[1];
  const token = fromLink ? safeDecode(fromLink) : text;
  return /^[A-Za-z0-9_-]{20,200}$/.test(token) ? token : null;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function adminLink(origin: string, token: string): string {
  return `${origin}/admin?token=${encodeURIComponent(token)}`;
}
