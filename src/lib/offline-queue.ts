// Admin write queue: buffers field actions (scores, penalties, current bar)
// while offline and syncs them in order when the connection returns.
// Persisted per event so nothing is lost if the browser is closed.

import type { AdminActionInput } from "./server/admin-actions";
import type { EventSnapshot, PenaltyLogRow, ScoreRow } from "./types";

export type QueueableAction = Extract<
  AdminActionInput,
  { action: "setScore" | "addPenalty" | "deletePenalty" | "setCurrentBar" }
>;

export interface QueuedOp {
  id: string;
  action: QueueableAction;
  key: string;
  createdAt: number;
  attempts: number;
  lastError?: string;
}

export interface SettledOp {
  action: QueueableAction;
  settledAt: number;
}

export interface QueueState {
  pending: QueuedOp[];
  /** Successfully sent ops that the latest snapshot may not reflect yet. */
  settled: SettledOp[];
  syncing: boolean;
  /** Last transient (network/server) failure; cleared on success. */
  offline: boolean;
}

export interface QueueStorage {
  load(): QueuedOp[];
  save(ops: QueuedOp[]): void;
}

export class SendError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message);
  }
}

function keyFor(a: QueueableAction): string {
  switch (a.action) {
    case "setScore":
      return `score:${a.barId}:${a.playerId}`;
    case "setCurrentBar":
      return "currentBar";
    case "addPenalty":
      return `penalty:${a.id}`;
    case "deletePenalty":
      return `penalty-delete:${a.penaltyId}`;
  }
}

const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
const SETTLED_TTL_MS = 60_000;

export class AdminQueue {
  private ops: QueuedOp[];
  private settled: SettledOp[] = [];
  private inFlight: string | null = null;
  private offline = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private snapshotCache: QueueState | null = null;
  private seq = 0;

  constructor(
    private storage: QueueStorage,
    private send: (action: QueueableAction) => Promise<void>,
    private onRejected: (op: QueuedOp, error: Error) => void = () => {},
    private now: () => number = Date.now,
  ) {
    this.ops = storage.load();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getState(): QueueState {
    this.snapshotCache ??= {
      pending: [...this.ops],
      settled: [...this.settled],
      syncing: this.inFlight !== null,
      offline: this.offline,
    };
    return this.snapshotCache;
  }

  private changed(): void {
    this.snapshotCache = null;
    this.storage.save(this.ops);
    for (const fn of this.listeners) fn();
  }

  enqueue(action: QueueableAction): void {
    const key = keyFor(action);

    // Deleting a penalty that was never sent: just drop both.
    if (action.action === "deletePenalty") {
      const idx = this.ops.findIndex((o) => o.key === `penalty:${action.penaltyId}` && o.id !== this.inFlight);
      if (idx >= 0) {
        this.ops.splice(idx, 1);
        this.changed();
        return;
      }
    }

    // Coalesce: a newer value for the same target replaces a not-yet-sent one.
    const existing = this.ops.findIndex((o) => o.key === key && o.id !== this.inFlight);
    const op: QueuedOp = { id: `${this.now()}-${this.seq++}`, action, key, createdAt: this.now(), attempts: 0 };
    if (existing >= 0) this.ops.splice(existing, 1);
    this.ops.push(op);
    this.changed();
    // While backing off after a failure, wait for the retry timer (or an `online` event → flush()).
    if (!this.retryTimer) void this.flush();
  }

  /** Sends queued ops one by one, in order. Safe to call any time. */
  async flush(): Promise<void> {
    if (this.inFlight !== null) return;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    while (this.ops.length > 0) {
      const op = this.ops[0];
      this.inFlight = op.id;
      this.changed();
      try {
        await this.send(op.action);
        this.ops = this.ops.filter((o) => o.id !== op.id);
        this.settled = [...this.settled.filter((s) => this.now() - s.settledAt < SETTLED_TTL_MS), { action: op.action, settledAt: this.now() }];
        this.offline = false;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        const retryable = err instanceof SendError ? err.retryable : true;
        if (retryable) {
          op.attempts += 1;
          op.lastError = error.message;
          this.offline = true;
          this.inFlight = null;
          const delay = BACKOFF_MS[Math.min(op.attempts - 1, BACKOFF_MS.length - 1)];
          this.retryTimer = setTimeout(() => void this.flush(), delay);
          this.changed();
          return;
        }
        // Permanent rejection (validation, finished event, bad token): drop and report.
        this.ops = this.ops.filter((o) => o.id !== op.id);
        this.onRejected(op, error);
      } finally {
        this.inFlight = null;
      }
    }
    this.changed();
  }

  /** Forget settled ops that a snapshot fetched after `fetchStartedAt` already contains. */
  pruneSettled(fetchStartedAt: number): void {
    const before = this.settled.length;
    this.settled = this.settled.filter((s) => s.settledAt > fetchStartedAt);
    if (this.settled.length !== before) this.changed();
  }

  dispose(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.listeners.clear();
  }
}

/** Applies not-yet-confirmed admin actions on top of a snapshot for optimistic UI. */
export function applyPending(snap: EventSnapshot, actions: QueueableAction[]): EventSnapshot {
  if (actions.length === 0) return snap;
  let { scores, penaltyLog, event } = snap;
  for (const a of actions) {
    switch (a.action) {
      case "setScore": {
        const rest = scores.filter((s) => !(s.bar_id === a.barId && s.player_id === a.playerId));
        scores =
          a.strokes === null || a.strokes === undefined
            ? rest
            : [
                ...rest,
                {
                  id: `pending-${a.barId}-${a.playerId}`,
                  event_id: event.id,
                  bar_id: a.barId,
                  player_id: a.playerId,
                  strokes: a.strokes,
                  updated_at: new Date().toISOString(),
                } satisfies ScoreRow,
              ];
        break;
      }
      case "addPenalty": {
        if (penaltyLog.some((p) => p.id === a.id)) break;
        const type = a.penaltyTypeId ? snap.penaltyTypes.find((t) => t.id === a.penaltyTypeId) : null;
        const label = a.label ?? type?.name;
        const strokes = a.strokes ?? type?.strokes;
        if (!label || strokes === undefined) break;
        const row: PenaltyLogRow = {
          id: a.id,
          event_id: event.id,
          penalty_type_id: a.penaltyTypeId ?? null,
          player_id: a.playerId ?? null,
          team_id: a.teamId ?? null,
          bar_id: a.barId ?? null,
          label,
          strokes,
          note: a.note ?? "",
          created_at: new Date().toISOString(),
        };
        penaltyLog = [row, ...penaltyLog];
        break;
      }
      case "deletePenalty":
        penaltyLog = penaltyLog.filter((p) => p.id !== a.penaltyId);
        break;
      case "setCurrentBar":
        event = { ...event, current_bar_id: a.barId };
        break;
    }
  }
  return { ...snap, event, scores, penaltyLog };
}

export function localQueueStorage(eventId: string): QueueStorage {
  const key = `pubgolf.queue.v1.${eventId}`;
  return {
    load() {
      try {
        const raw = window.localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as QueuedOp[]) : [];
      } catch {
        return [];
      }
    },
    save(ops) {
      try {
        if (ops.length === 0) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, JSON.stringify(ops));
      } catch {
        // storage unavailable: queue still works in memory
      }
    },
  };
}
