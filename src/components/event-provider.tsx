"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ApiError, adminRequest, claimPlayer } from "@/lib/admin-api";
import type { AdminActionInput } from "@/lib/server/admin-actions";
import {
  AdminQueue,
  SendError,
  applyPending,
  localQueueStorage,
  type QueueState,
  type QueueableAction,
} from "@/lib/offline-queue";
import { NotFoundError, loadSnapshot } from "@/lib/snapshot";
import { computeStandings, type Standings } from "@/lib/standings";
import {
  cacheSnapshot,
  getAdminSessionByCode,
  getCachedSnapshot,
  getCharacter,
  getClaim,
  getDeviceToken,
  isWatching,
  setCharacter,
  setClaim,
  setLastEvent,
  storeWatching,
  type AdminSession,
} from "@/lib/storage";
import { getBrowserDb } from "@/lib/supabase-browser";
import type { EventSnapshot } from "@/lib/types";
import { useIsClient } from "@/lib/use-is-client";
import { PhotoContext, useToast } from "./ui";

const REALTIME_TABLES = ["teams", "players", "bars", "scores", "penalty_types", "penalty_log"] as const;
const REFRESH_DEBOUNCE_MS = 150;
const FALLBACK_POLL_MS = 30_000;
const DEGRADED_POLL_MS = 5_000;

export type LoadState = "loading" | "ready" | "not-found" | "error";
/** live = realtime connected; polling = online but realtime unavailable; offline = last fetch failed. */
export type LiveState = "connecting" | "live" | "polling" | "offline";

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
  /** Queues a field action (score, penalty, current bar): optimistic, works offline, syncs automatically. */
  submit: (action: QueueableAction) => void;
  queue: QueueState;
  meId: string | null;
  /** This device follows the event without a character. */
  watching: boolean;
  setWatching: (watching: boolean) => void;
  /** True while this device's stored pick is being checked with the server. */
  claimChecking: boolean;
  /** Claims a character for this device (once). Returns an error message on failure. */
  claim: (playerId: string) => Promise<string | null>;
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

const EMPTY_STANDINGS: Standings = { players: [], teams: [], countedBars: [] };
const EMPTY_QUEUE: QueueState = { pending: [], settled: [], syncing: false, offline: false };
const noopSubscribe = () => () => {};

export function EventProvider({ code, children }: { code: string; children: ReactNode }) {
  const toast = useToast();
  const isClient = useIsClient();
  // Device-local state, read once on the client (null during SSR/hydration).
  const cached = useMemo(() => (isClient ? getCachedSnapshot(code) : null), [isClient, code]);
  const storedAdmin = useMemo<AdminSession | null>(() => (isClient ? getAdminSessionByCode(code) : null), [isClient, code]);

  const [fresh, setFresh] = useState<{ snapshot: EventSnapshot; at: number; startedAt: number } | null>(null);
  const [failure, setFailure] = useState<{ notFound: boolean; message: string } | null>(null);
  const [channel, setChannel] = useState<"connecting" | "live" | "error">("connecting");
  const [meVersion, setMeVersion] = useState(0);

  const inFlight = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchOnce = useCallback(async () => {
    const startedAt = Date.now();
    try {
      const snap = await loadSnapshot(getBrowserDb(), code);
      setFresh({ snapshot: snap, at: Date.now(), startedAt });
      setFailure(null);
      cacheSnapshot(code, snap);
    } catch (err) {
      // Keep showing the last known snapshot (offline-friendly).
      setFailure({ notFound: err instanceof NotFoundError, message: err instanceof Error ? err.message : "Loading failed" });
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

  const baseSnapshot = fresh?.snapshot ?? cached?.snapshot ?? null;
  const syncedAt = fresh?.at ?? cached?.savedAt ?? null;
  const state: LoadState = failure?.notFound
    ? "not-found"
    : baseSnapshot
      ? "ready"
      : failure
        ? "error"
        : "loading";
  const error = failure?.message ?? null;
  const live: LiveState = failure ? "offline" : channel === "live" ? "live" : channel === "error" ? "polling" : "connecting";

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

  const eventId = baseSnapshot?.event.id ?? null;
  // "Me" = the character this device has claimed for this event (one device per character).
  const storedClaim = useMemo(
    () => (isClient && eventId ? getClaim(eventId) : null),
    // meVersion re-reads storage after a claim changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isClient, eventId, meVersion],
  );
  const meId = storedClaim && baseSnapshot?.players.some((p) => p.id === storedClaim) ? storedClaim : null;
  const watching = useMemo(
    () => isClient && !!eventId && isWatching(eventId),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- meVersion re-reads storage
    [isClient, eventId, meVersion],
  );
  const setWatching = useCallback(
    (value: boolean) => {
      if (!eventId) return;
      storeWatching(eventId, value);
      setMeVersion((v) => v + 1);
    },
    [eventId],
  );
  // Event id whose stored pick has been checked with the server (state, so the gate re-renders).
  const [checkedEvent, setCheckedEvent] = useState<string | null>(null);
  const verified = useRef<string | null>(null);

  // Once per event: re-verify the stored pick with the server, or auto-pick the
  // character this device used in earlier events if it is still free.
  const players = baseSnapshot?.players;
  useEffect(() => {
    if (!isClient || !eventId || !players || verified.current === eventId) return;
    verified.current = eventId;
    const device = getDeviceToken();
    const stored = getClaim(eventId);
    const remembered = getCharacter()?.trim().toLowerCase();
    const candidate = stored ?? players.find((p) => !p.claimed_at && p.name.trim().toLowerCase() === remembered)?.id ?? null;
    const check = candidate
      ? claimPlayer(eventId, candidate, device).then((res) => {
          if (res.ok) setClaim(eventId, candidate);
          else if (res.status === 409) setClaim(eventId, res.playerId ?? null);
          // Offline (status 0): keep trusting the stored pick until we can check.
        })
      : Promise.resolve();
    void check.then(() => {
      setMeVersion((v) => v + 1);
      setCheckedEvent(eventId);
    });
  }, [isClient, eventId, players]);
  const claimChecking = !!eventId && checkedEvent !== eventId;
  // Only trust a stored admin session if it belongs to the event actually loaded.
  const admin = storedAdmin && (!baseSnapshot || storedAdmin.eventId === baseSnapshot.event.id) ? storedAdmin : null;
  const adminEventId = admin?.eventId ?? null;
  const adminToken = admin?.token ?? null;

  // Admin write queue (one per event and device).
  const adminQueue = useMemo(() => {
    if (!isClient || !adminEventId || !adminToken) return null;
    return new AdminQueue(
      localQueueStorage(adminEventId),
      async (action) => {
        try {
          await adminRequest(adminEventId, adminToken, action);
        } catch (err) {
          const retryable = err instanceof ApiError ? err.retryable : true;
          throw new SendError((err as Error).message, retryable);
        }
      },
      (_op, err) => toast(`Not saved: ${err.message}`, "error"),
    );
  }, [isClient, adminEventId, adminToken, toast]);

  useEffect(() => {
    if (!adminQueue) return;
    void adminQueue.flush(); // send anything left over from a previous session
    // Each confirmed write → reload so everyone (incl. this device) sees server state.
    const unsubscribe = adminQueue.subscribe(() => {
      if (adminQueue.getState().settled.length) refresh();
    });
    const onOnline = () => void adminQueue.flush();
    window.addEventListener("online", onOnline);
    return () => {
      unsubscribe();
      window.removeEventListener("online", onOnline);
      adminQueue.dispose();
    };
  }, [adminQueue, refresh]);

  const queue = useSyncExternalStore(
    adminQueue ? (fn) => adminQueue.subscribe(fn) : noopSubscribe,
    () => adminQueue?.getState() ?? EMPTY_QUEUE,
    () => EMPTY_QUEUE,
  );

  // Once a snapshot fetched after a write arrives, the optimistic copy is no longer needed.
  useEffect(() => {
    if (adminQueue && fresh) adminQueue.pruneSettled(fresh.startedAt);
  }, [adminQueue, fresh]);

  const snapshot = useMemo(() => {
    if (!baseSnapshot) return null;
    const overlay = [...queue.settled.map((s) => s.action), ...queue.pending.map((p) => p.action)];
    return applyPending(baseSnapshot, overlay);
  }, [baseSnapshot, queue]);

  const submit = useCallback(
    (action: QueueableAction) => {
      if (!adminQueue) {
        toast("No admin access on this device", "error");
        return;
      }
      adminQueue.enqueue(action);
    },
    [adminQueue, toast],
  );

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
        setChannel("live");
        refresh(); // catch up on anything missed while connecting
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setChannel("error");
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
    const onOffline = () => setFailure({ notFound: false, message: "No connection" });
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    // Without a realtime connection, poll fast enough that everyone still sees updates within seconds.
    const interval = channel === "live" ? FALLBACK_POLL_MS : DEGRADED_POLL_MS;
    const poll = setInterval(() => document.visibilityState === "visible" && refresh(), interval);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(poll);
    };
  }, [refresh, channel]);

  const runAdmin = useCallback(
    async <T,>(action: AdminActionInput, opts?: { silent?: boolean }): Promise<T> => {
      if (!admin) throw new ApiError(403, "No admin access on this device");
      try {
        const result = await adminRequest<T>(admin.eventId, admin.token, action);
        refresh();
        return result;
      } catch (err) {
        if (!opts?.silent) {
          const msg = err instanceof ApiError && err.status === 403 ? "Admin link invalid – please open it again" : (err as Error).message;
          toast(msg, "error");
        }
        throw err;
      }
    },
    [admin, refresh, toast],
  );

  const claim = useCallback(
    async (playerId: string): Promise<string | null> => {
      if (!eventId) return "Event not loaded";
      const res = await claimPlayer(eventId, playerId, getDeviceToken());
      if (!res.ok) {
        if (res.status === 409 && res.playerId) setClaim(eventId, res.playerId);
        setMeVersion((v) => v + 1);
        refresh();
        return res.error;
      }
      setClaim(eventId, playerId);
      storeWatching(eventId, false);
      setCharacter(baseSnapshot?.players.find((p) => p.id === playerId)?.name ?? null);
      setMeVersion((v) => v + 1);
      refresh();
      return null;
    },
    [eventId, baseSnapshot, refresh],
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
    submit,
    queue,
    meId,
    watching,
    setWatching,
    claimChecking,
    claim,
  };

  const photos = useMemo(
    () =>
      new Map(
        (snapshot?.players ?? [])
          .filter((p) => p.photo_version > 0)
          .map((p) => [p.name.trim().toLowerCase(), `/api/players/${p.id}/photo?v=${p.photo_version}`]),
      ),
    [snapshot],
  );

  return (
    <EventContext.Provider value={value}>
      <PhotoContext.Provider value={photos}>{children}</PhotoContext.Provider>
    </EventContext.Provider>
  );
}
