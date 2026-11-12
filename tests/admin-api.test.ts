/**
 * Proves at the API level that writes require the event's admin token:
 * missing/wrong/foreign tokens are rejected before anything touches the DB.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashToken, generateAdminToken, tokenMatchesHash } from "@/lib/server/tokens";
import { FakeDb } from "./fake-db";

const fake = { db: new FakeDb() };
vi.mock("@/lib/server/supabase-admin", () => ({ getAdminDb: () => fake.db.client }));

const { POST: adminPOST } = await import("@/app/api/events/[eventId]/admin/route");
const { POST: joinPOST } = await import("@/app/api/events/[eventId]/join/route");
const { POST: sessionPOST } = await import("@/app/api/admin/session/route");

const EVENT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EVENT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BAR = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PLAYER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

let tokenA: string;
let tokenB: string;

function seed() {
  fake.db = new FakeDb();
  tokenA = generateAdminToken();
  tokenB = generateAdminToken();
  const t = fake.db.tables;
  t.events = [
    { id: EVENT_A, name: "A", status: "live", current_bar_id: null, allow_self_join: true },
    { id: EVENT_B, name: "B", status: "live", current_bar_id: null, allow_self_join: true },
  ];
  t.event_secrets = [
    { event_id: EVENT_A, admin_token_hash: hashToken(tokenA) },
    { event_id: EVENT_B, admin_token_hash: hashToken(tokenB) },
  ];
  t.bars = [{ id: BAR, event_id: EVENT_A, position: 1, name: "Bar", par: 3 }];
  t.players = [{ id: PLAYER, event_id: EVENT_A, name: "Alex", emoji: "" }];
  t.scores = [];
  t.audit_log = [];
}

function call(eventId: string, body: unknown, headers: Record<string, string> = {}) {
  const req = new Request(`http://test/api/events/${eventId}/admin`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return adminPOST(req, { params: Promise.resolve({ eventId }) });
}

const setScore = { action: "setScore", barId: BAR, playerId: PLAYER, strokes: 2 };

beforeEach(seed);

describe("admin write endpoint", () => {
  it("rejects a request without token (401) and writes nothing", async () => {
    const res = await call(EVENT_A, setScore);
    expect(res.status).toBe(401);
    expect(fake.db.writes).toEqual([]);
  });

  it.each([
    ["wrong token", () => `Bearer ${generateAdminToken()}`],
    ["empty bearer", () => "Bearer "],
    ["token without Bearer prefix", () => tokenA],
    ["token hash instead of token", () => `Bearer ${hashToken(tokenA)}`],
    ["other event's token", () => `Bearer ${tokenB}`],
    ["absurdly long token", () => `Bearer ${"x".repeat(5000)}`],
  ])("rejects %s and writes nothing", async (_label, header) => {
    const res = await call(EVENT_A, setScore, { authorization: header() });
    expect([401, 403]).toContain(res.status);
    expect(fake.db.writes).toEqual([]);
    expect(fake.db.tables.scores).toEqual([]);
  });

  it("rejects a non-uuid / unknown event id", async () => {
    for (const id of ["not-a-uuid", "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"]) {
      const res = await call(id, setScore, { authorization: `Bearer ${tokenA}` });
      expect(res.status).toBe(403);
    }
    expect(fake.db.writes).toEqual([]);
  });

  it("checks the token before validating the body", async () => {
    const res = await call(EVENT_A, { action: "nonsense" });
    expect(res.status).toBe(401);
  });

  it("accepts the correct token and writes the score plus an audit entry", async () => {
    const res = await call(EVENT_A, setScore, { authorization: `Bearer ${tokenA}` });
    expect(res.status).toBe(200);
    expect(fake.db.tables.scores).toMatchObject([{ bar_id: BAR, player_id: PLAYER, strokes: 2, event_id: EVENT_A }]);
    expect(fake.db.tables.audit_log).toMatchObject([{ action: "setScore", before: { strokes: null }, after: { strokes: 2 } }]);
  });

  it("cannot touch rows of another event even with a valid token for that event", async () => {
    // Token B is valid for event B, but the bar/player belong to event A.
    const res = await call(EVENT_B, setScore, { authorization: `Bearer ${tokenB}` });
    expect(res.status).toBe(404);
    expect(fake.db.tables.scores).toEqual([]);
  });

  it("rejects invalid input with 400", async () => {
    const res = await call(EVENT_A, { ...setScore, strokes: 99 }, { authorization: `Bearer ${tokenA}` });
    expect(res.status).toBe(400);
    expect(fake.db.writes).toEqual([]);
  });

  it("treats a finished event as read-only except reopening", async () => {
    fake.db.tables.events[0].status = "finished";
    const auth = { authorization: `Bearer ${tokenA}` };
    expect((await call(EVENT_A, setScore, auth)).status).toBe(409);
    expect(fake.db.tables.scores).toEqual([]);
    expect((await call(EVENT_A, { action: "setStatus", status: "live" }, auth)).status).toBe(200);
    expect((await call(EVENT_A, setScore, auth)).status).toBe(200);
  });

  it("is idempotent for replayed penalties from the offline queue", async () => {
    const auth = { authorization: `Bearer ${tokenA}` };
    const body = { action: "addPenalty", id: "ffffffff-ffff-4fff-8fff-ffffffffffff", playerId: PLAYER, label: "Verschüttet", strokes: 1 };
    expect((await call(EVENT_A, body, auth)).status).toBe(200);
    expect((await call(EVENT_A, body, auth)).status).toBe(200);
    expect(fake.db.tables.penalty_log).toHaveLength(1);
  });
});

describe("participant join endpoint", () => {
  function join(eventId: string, body: unknown) {
    const req = new Request(`http://test/api/events/${eventId}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return joinPOST(req, { params: Promise.resolve({ eventId }) });
  }

  it("ignores smuggled score fields and only ever creates a player", async () => {
    const res = await join(EVENT_A, { name: "Sam", ...setScore, team_id: "x", event_id: EVENT_B });
    expect(res.status).toBe(200);
    expect(fake.db.writes.map((w) => w.table).sort()).toEqual(["audit_log", "players"]);
    expect(fake.db.tables.scores).toEqual([]);
    const sam = fake.db.tables.players.find((p) => p.name === "Sam");
    expect(sam).toMatchObject({ event_id: EVENT_A, emoji: "" });
    expect(sam).not.toHaveProperty("team_id");
  });

  it("writes nothing when the name already exists", async () => {
    const res = await join(EVENT_A, { name: "alex" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ data: { created: false, player: { id: PLAYER } } });
    expect(fake.db.writes).toEqual([]);
  });

  it("refuses when self-join is disabled or the event is finished", async () => {
    fake.db.tables.events[0].allow_self_join = false;
    expect((await join(EVENT_A, { name: "Neu" })).status).toBe(403);
    fake.db.tables.events[0].allow_self_join = true;
    fake.db.tables.events[0].status = "finished";
    expect((await join(EVENT_A, { name: "Neu" })).status).toBe(409);
    expect(fake.db.writes).toEqual([]);
  });
});

describe("admin session lookup", () => {
  function session(token: string) {
    return sessionPOST(
      new Request("http://test/api/admin/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      }),
    );
  }

  it("resolves a valid token to its event", async () => {
    fake.db.tables.events[0].join_code = "ABC234";
    const res = await session(tokenA);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ data: { eventId: EVENT_A, joinCode: "ABC234" } });
  });

  it("rejects an unknown token", async () => {
    expect((await session(generateAdminToken())).status).toBe(403);
  });
});

describe("token helpers", () => {
  it("generates 32-byte tokens and compares hashes", () => {
    const t = generateAdminToken();
    expect(Buffer.from(t, "base64url")).toHaveLength(32);
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenMatchesHash(t, hashToken(t))).toBe(true);
    expect(tokenMatchesHash(t + "x", hashToken(t))).toBe(false);
    expect(tokenMatchesHash(t, "not-hex")).toBe(false);
  });
});
