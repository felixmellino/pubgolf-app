import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminQueue, SendError, applyPending, type QueueableAction, type QueuedOp, type QueueStorage } from "@/lib/offline-queue";
import type { EventSnapshot } from "@/lib/types";

const BAR = "b1";
const P1 = "p1";

function memoryStorage(initial: QueuedOp[] = []): QueueStorage & { data: QueuedOp[] } {
  const s = {
    data: initial,
    load: () => JSON.parse(JSON.stringify(s.data)) as QueuedOp[],
    save: (ops: QueuedOp[]) => {
      s.data = JSON.parse(JSON.stringify(ops));
    },
  };
  return s;
}

const score = (strokes: number | null, playerId = P1): QueueableAction => ({ action: "setScore", barId: BAR, playerId, strokes });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("AdminQueue", () => {
  it("sends ops in order", async () => {
    const sent: QueueableAction[] = [];
    const q = new AdminQueue(memoryStorage(), async (a) => void sent.push(a));
    q.enqueue(score(3));
    q.enqueue(score(2, "p2"));
    await vi.runAllTimersAsync();
    expect(sent).toEqual([score(3), score(2, "p2")]);
    expect(q.getState().pending).toEqual([]);
  });

  it("buffers while offline, retries with backoff, and syncs on reconnect", async () => {
    let online = false;
    const sent: QueueableAction[] = [];
    const q = new AdminQueue(memoryStorage(), async (a) => {
      if (!online) throw new SendError("Keine Verbindung", true);
      sent.push(a);
    });
    q.enqueue(score(3));
    await vi.advanceTimersByTimeAsync(0);
    expect(q.getState()).toMatchObject({ offline: true, pending: [{ attempts: 1 }] });

    // More taps while offline coalesce into the latest value.
    q.enqueue(score(4));
    q.enqueue(score(5));
    expect(q.getState().pending.map((o) => o.action)).toEqual([score(5)]);

    online = true;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent).toEqual([score(5)]);
    expect(q.getState()).toMatchObject({ offline: false, pending: [] });
  });

  it("survives a reload via storage", async () => {
    const storage = memoryStorage();
    const q1 = new AdminQueue(storage, async () => {
      throw new SendError("offline", true);
    });
    q1.enqueue(score(4));
    await vi.advanceTimersByTimeAsync(0);
    q1.dispose();

    const sent: QueueableAction[] = [];
    const q2 = new AdminQueue(storage, async (a) => void sent.push(a));
    expect(q2.getState().pending).toHaveLength(1);
    await q2.flush();
    expect(sent).toEqual([score(4)]);
    expect(storage.data).toEqual([]);
  });

  it("drops permanently rejected ops and reports them", async () => {
    const rejected: string[] = [];
    const sent: QueueableAction[] = [];
    const q = new AdminQueue(
      memoryStorage(),
      async (a) => {
        if (a.action === "setScore" && a.strokes === 99) throw new SendError("Ungültig", false);
        sent.push(a);
      },
      (_op, err) => rejected.push(err.message),
    );
    q.enqueue(score(99));
    q.enqueue(score(2, "p2"));
    await vi.runAllTimersAsync();
    expect(rejected).toEqual(["Ungültig"]);
    expect(sent).toEqual([score(2, "p2")]);
  });

  it("cancels an unsent penalty instead of sending add + delete", async () => {
    const sent: QueueableAction[] = [];
    let online = false;
    const q = new AdminQueue(memoryStorage(), async (a) => {
      if (!online) throw new SendError("offline", true);
      sent.push(a);
    });
    q.enqueue({ action: "setCurrentBar", barId: BAR }); // blocks the queue while offline
    await vi.advanceTimersByTimeAsync(0);
    q.enqueue({ action: "addPenalty", id: "x1", playerId: P1, label: "Verschüttet", strokes: 1 });
    q.enqueue({ action: "deletePenalty", penaltyId: "x1" });
    online = true;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent).toEqual([{ action: "setCurrentBar", barId: BAR }]);
  });

  it("does not coalesce into an op that is already in flight", async () => {
    const sent: QueueableAction[] = [];
    let release!: () => void;
    const q = new AdminQueue(memoryStorage(), (a) => {
      sent.push(a);
      return sent.length === 1 ? new Promise<void>((r) => (release = r)) : Promise.resolve();
    });
    q.enqueue(score(3));
    await vi.advanceTimersByTimeAsync(0);
    q.enqueue(score(4));
    release();
    await vi.runAllTimersAsync();
    expect(sent).toEqual([score(3), score(4)]);
  });
});

describe("applyPending", () => {
  const snap = {
    event: { id: "e", current_bar_id: null },
    scores: [{ id: "s", event_id: "e", bar_id: BAR, player_id: P1, strokes: 5, updated_at: "" }],
    penaltyLog: [],
    penaltyTypes: [{ id: "t1", event_id: "e", name: "Verschüttet", strokes: 1, description: "", sort_order: 0, created_at: "" }],
    players: [],
    teams: [],
    bars: [],
  } as unknown as EventSnapshot;

  it("overlays scores, penalties and current bar", () => {
    const out = applyPending(snap, [
      score(2),
      { action: "addPenalty", id: "x", playerId: P1, penaltyTypeId: "t1" },
      { action: "setCurrentBar", barId: BAR },
    ]);
    expect(out.scores).toMatchObject([{ bar_id: BAR, player_id: P1, strokes: 2 }]);
    expect(out.penaltyLog).toMatchObject([{ id: "x", label: "Verschüttet", strokes: 1 }]);
    expect(out.event.current_bar_id).toBe(BAR);
  });

  it("removes a score set to null", () => {
    expect(applyPending(snap, [score(null)]).scores).toEqual([]);
  });
});
