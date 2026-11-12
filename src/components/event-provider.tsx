"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, adminRequest } from "@/lib/admin-api";
import type { AdminActionInput } from "@/lib/server/admin-actions";
import { NotFoundError, loadSnapshot } from "@/lib/snapshot";
import { computeStandings, type Standings } from "@/lib/standings";
import {
  cacheSnapshot,
  getAdminSessionByCode,
  getCachedSnapshot,
  getMe,
  setLastEvent,
  setMe as storeMe,
  type AdminSession,
} from "@/lib/storage";
import { getBrowserDb } from "@/lib/supabase-browser";
import type { EventSnapshot } from "@/lib/types";
import { useIsClient } from "@/lib/use-is-client";
import { useToast } from "./ui";

const REALTIME_TABLES = ["teams", "players", "bars", "scores", "penalty_types", "penalty_log"] as const;
const REFRESH_DEBOUNCE_MS = 150;
const FALLBACK_POLL_MS = 30_000;

export type LoadState = "loading" | "ready" | "not-found" | "error";
export type LiveState = "connecting" | "live" | "offline";

interface EventContextValue {
  code: string;
  state: LoadState;
  error: string | null;
  snapshot: EventSnapshot | null;
  standings: Standings;
  live: LiveState;
  /** Epoch ms of the last successful load (or of the cached snapshot). */
  syncedAt: number | null;
  refresh: () => void;
  admin: AdminSession | null;
  /** Sends an admin action immediately. Throws ApiError on failure (and shows a toast). */
  runAdmin: <T = unknown>(action: AdminActionInput, opts?: { silent?: boolean }) => Promise<T>;
  meId: string | null;
  setMe: (playerId: string | null) => void;
}

const EventContext = createContext<EventContextValue | null>(null);

export function useEvent(): EventContextValue {
  const ctx = useContext(EventContext);
  if (!ctx) throw new Error("useEvent must be used inside <EventProvider>");
  return ctx;
}

/** Narrowed access for views that render only once the snapshot exists. */
export function useSnapshot(): EventSnapshot {
  const { snapshot } = useEvent();
  if (!snapshot) throw new Error("Snapshot not loaded");
  return snapshot;
}

const EMPTY_STANDINGS: Standings = { players: [], teams: [] };

export function EventProvider({ code, children }: { code: string; children: ReactNode }) {
  const toast = useToast();
  const isClient = useIsClient();
  // Device-local state, read once on the client (null during SSR/hydration).
  const cached = useMemo(() => (isClient ? getCachedSnapshot(code) : null), [isClient, code]);
  const storedAdmin = useMemo<AdminSession | null>(() => (isClient ? getAdminSessionByCode(code) : null), [isClient, code]);

  const [fresh, setFresh] = useState<{ snapshot: EventSnapshot; at: number } | null>(null);
  const [failure, setFailure] = useState<{ notFound: boolean; message: string } | null>(null);
  const [live, setLive] = useState<LiveState>("connecting");
  const [meVersion, setMeVersion] = useState(0);

  const inFlight = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchOnce = useCallback(async () => {
    try {
      const snap = await loadSnapshot(getBrowserDb(), code);
      setFresh({ snapshot: snap, at: Date.now() });
      setFailure(null);
      cacheSnapshot(code, snap);
    } catch (err) {
      // Keep showing the last known snapshot (offline-friendly).
      setFailure({ notFound: err instanceof NotFoundError, message: err instanceof Error ? err.message : "Laden fehlgeschlagen" });
      if (!(err instanceof NotFoundError)) setLive("offline");
    }
  }, [code]);

  /** Serialized loader: concurrent calls coalesce into one extra run. */
  const load = useCallback(async () => {
    if (inFlight.current) {
      again.current = true;
      return;
    }
    inFlight.current = true;
    try {
      do {
        again.current = false;
        await fetchOnce();
      } while (again.current);
    } finally {
      inFlight.current = false;
    }
  }, [fetchOnce]);

  const snapshot = fresh?.snapshot ?? cached?.snapshot ?? null;
  const syncedAt = fresh?.at ?? cached?.savedAt ?? null;
  const state: LoadState = failure?.notFound
    ? "not-found"
    : snapshot
      ? "ready"
      : failure
        ? "error"
        : "loading";
  const error = failure?.message ?? null;

  const refresh = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(), REFRESH_DEBOUNCE_MS);
  }, [load]);

  // Initial load. Cached data (if any) is already shown meanwhile.
  useEffect(() => {
    setLastEvent(code);
    void load();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [code, load]);

  const eventId = snapshot?.event.id ?? null;
  const meId = useMemo(
    () => (isClient && eventId ? getMe(eventId) : null),
    // meVersion re-reads storage after setMe().
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isClient, eventId, meVersion],
  );
  // Only trust a stored admin session if it belongs to the event actually loaded.
  const admin = storedAdmin && (!snapshot || storedAdmin.eventId === snapshot.event.id) ? storedAdmin : null;

  // Realtime: any change for this event triggers a debounced snapshot reload.
  useEffect(() => {
    if (!eventId) return;
    let db;
    try {
      db = getBrowserDb();
    } catch {
      return;
    }
    const channel = db.channel(`event:${eventId}`);
    channel.on("postgres_changes", { event: "*", schema: "public", table: "events", filter: `id=eq.${eventId}` }, refresh);
    for (const table of REALTIME_TABLES) {
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `event_id=eq.${eventId}` }, refresh);
      // Supabase can't filter DELETE events, so listen unfiltered and just refetch.
      channel.on("postgres_changes", { event: "DELETE", schema: "public", table }, refresh);
    }
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setLive("live");
        refresh(); // catch up on anything missed while connecting
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setLive("offline");
      }
    });
    return () => {
      void db.removeChannel(channel);
    };
  }, [eventId, refresh]);

  // Fallbacks: refetch when the tab becomes visible / the network returns, and poll slowly.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && refresh();
    const onOnline = () => refresh();
    const onOffline = () => setLive("offline");
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const poll = setInterval(() => document.visibilityState === "visible" && refresh(), FALLBACK_POLL_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(poll);
    };
  }, [refresh]);

  const runAdmin = useCallback(
    async <T,>(action: AdminActionInput, opts?: { silent?: boolean }): Promise<T> => {
      if (!admin) throw new ApiError(403, "Kein Admin-Zugang auf diesem Gerät");
      try {
        const result = await adminRequest<T>(admin.eventId, admin.token, action);
        refresh();
        return result;
      } catch (err) {
        if (!opts?.silent) {
          const msg = err instanceof ApiError && err.status === 403 ? "Admin-Link ungültig – bitte erneut öffnen" : (err as Error).message;
          toast(msg, "error");
        }
        throw err;
      }
    },
    [admin, refresh, toast],
  );

  const setMe = useCallback(
    (playerId: string | null) => {
      if (!eventId) return;
      storeMe(eventId, playerId);
      setMeVersion((v) => v + 1);
    },
    [eventId],
  );

  const standings = useMemo(() => (snapshot ? computeStandings(snapshot) : EMPTY_STANDINGS), [snapshot]);

  const value: EventContextValue = {
    code,
    state,
    error,
    snapshot,
    standings,
    live,
    syncedAt,
    refresh,
    admin,
    runAdmin,
    meId,
    setMe,
  };

  return <EventContext.Provider value={value}>{children}</EventContext.Provider>;
}
