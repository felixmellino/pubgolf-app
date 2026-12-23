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
const { POST: sessionPOST } = await import("@/app/api/admin/session/route");
const { POST: claimPOST } = await import("@/app/api/events/[eventId]/claim/route");
const { POST: placesPOST } = await import("@/app/api/events/[eventId]/places/route");
const { POST: nearbyPOST } = await import("@/app/api/events/[eventId]/nearby-bars/route");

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

describe("teams", () => {
  const auth = () => ({ authorization: `Bearer ${tokenA}` });
  const P2 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

  it("creates a team with selected players and the next free color", async () => {
    fake.db.tables.players.push({ id: P2, event_id: EVENT_A, name: "Ben", team_id: null });
    fake.db.tables.teams = [{ id: "t-old", event_id: EVENT_A, name: "Alt", color: "blue" }];
    const res = await call(EVENT_A, { action: "createTeam", name: "Birdies", playerIds: [PLAYER, P2] }, auth());
    expect(res.status).toBe(200);
    const created = fake.db.tables.teams.find((t) => t.name === "Birdies")!;
    expect(created.color).toBe("orange");
    expect(fake.db.tables.players.map((p) => p.team_id)).toEqual([created.id, created.id]);
  });

  it("moves players between teams and removes unlisted members", async () => {
    fake.db.tables.players.push({ id: P2, event_id: EVENT_A, name: "Ben", team_id: "t1" });
    fake.db.tables.players[0].team_id = "t1";
    fake.db.tables.teams = [{ id: "t1", event_id: EVENT_A, name: "A", color: "blue" }, { id: "t2", event_id: EVENT_A, name: "B", color: "orange" }];
    const res = await call(EVENT_A, { action: "updateTeam", teamId: "t2".padEnd(8, "0") }, auth());
    expect(res.status).toBe(400); // not a uuid
    fake.db.tables.teams[1].id = "22222222-2222-4222-8222-222222222222";
    const ok = await call(EVENT_A, { action: "updateTeam", teamId: "22222222-2222-4222-8222-222222222222", playerIds: [P2] }, auth());
    expect(ok.status).toBe(200);
    expect(fake.db.tables.players.find((p) => p.id === P2)!.team_id).toBe("22222222-2222-4222-8222-222222222222");
    expect(fake.db.tables.players.find((p) => p.id === PLAYER)!.team_id).toBe("t1");
  });

  it("rejects players from another event", async () => {
    const res = await call(EVENT_B, { action: "createTeam", name: "X", playerIds: [PLAYER] }, { authorization: `Bearer ${tokenB}` });
    expect(res.status).toBe(404);
  });
});

describe("team draw", () => {
  const auth = () => ({ authorization: `Bearer ${tokenA}` });
  const draw = (undrawn: number, headers = auth()) => call(EVENT_A, { action: "drawPlayer", undrawn }, headers);
  const pid = (i: number) => `dddddddd-dddd-4ddd-8ddd-${String(i).padStart(12, "0")}`;

  function roster(n: number) {
    fake.db.tables.players = Array.from({ length: n }, (_, i) => ({ id: pid(i), event_id: EVENT_A, name: `P${i}`, team_id: null }));
    fake.db.tables.teams = [];
  }
  const sizes = () => fake.db.tables.teams.map((t) => fake.db.tables.players.filter((p) => p.team_id === t.id).length);

  it("is admin-only", async () => {
    roster(4);
    expect((await call(EVENT_A, { action: "drawPlayer", undrawn: 4 })).status).toBe(401);
    expect((await draw(4, { authorization: `Bearer ${tokenB}` })).status).toBe(403);
    expect(fake.db.writes).toEqual([]);
  });

  it("draws ten players into five teams of two, one at a time, only once", async () => {
    roster(10);
    for (let left = 10; left > 0; left--) {
      expect((await draw(left)).status).toBe(200);
      expect(fake.db.tables.players.filter((p) => !p.team_id)).toHaveLength(left - 1);
    }
    expect(sizes()).toEqual([2, 2, 2, 2, 2]);
    expect(fake.db.tables.teams.map((t) => t.name)).toEqual(["Team 1", "Team 2", "Team 3", "Team 4", "Team 5"]);
    expect(new Set(fake.db.tables.teams.map((t) => t.color)).size).toBe(5);
    expect((await draw(1)).status).toBe(409);
    expect(sizes()).toEqual([2, 2, 2, 2, 2]);
  });

  it("puts the odd one out into the last team", async () => {
    roster(5);
    for (let left = 5; left > 0; left--) await draw(left);
    expect(sizes()).toEqual([2, 3]);
  });

  it("draws one name when two requests arrive at the same moment", async () => {
    roster(10);
    for (let left = 10; left > 0; left--) {
      const results = await Promise.all([draw(left), draw(left), draw(left)]);
      expect(results.some((r) => r.status === 200)).toBe(true);
      expect(fake.db.tables.players.filter((p) => !p.team_id)).toHaveLength(left - 1);
    }
    expect(sizes()).toEqual([2, 2, 2, 2, 2]);
  });

  it("is random: starting over draws a different order, and everyone can come first", async () => {
    const first = new Set<string>();
    for (let i = 0; i < 120; i++) {
      roster(4);
      await draw(4); // the audit log keeps growing, as after deleting the teams
      first.add(fake.db.tables.players.find((p) => p.team_id)!.id as string);
    }
    expect(first.size).toBe(4);
  });

  it.each([
    [3, [3, 3, 4]],
    [4, [4, 4, 2]],
    [5, [5, 5]],
  ])("draws teams of %i", async (size, expected) => {
    roster(10);
    for (let undrawn = 10; undrawn > 0; undrawn--) {
      expect((await call(EVENT_A, { action: "drawPlayer", undrawn, size }, auth())).status).toBe(200);
    }
    expect(sizes()).toEqual(expected);
  });

  it("removes all teams for a new draw, keeps scores, and leaves other events alone", async () => {
    roster(4);
    for (let left = 4; left > 0; left--) await draw(left);
    fake.db.tables.scores = [{ id: "s", event_id: EVENT_A, bar_id: BAR, player_id: pid(0), strokes: 3 }];
    fake.db.tables.teams.push({ id: "other", event_id: EVENT_B, name: "B" });
    expect((await call(EVENT_A, { action: "resetTeams" })).status).toBe(401);
    expect(sizes().slice(0, 2)).toEqual([2, 2]);
    expect((await call(EVENT_A, { action: "resetTeams" }, auth())).status).toBe(200);
    expect(fake.db.tables.teams.map((t) => t.id)).toEqual(["other"]);
    expect(fake.db.tables.players.every((p) => p.team_id === null)).toBe(true);
    expect(fake.db.tables.scores).toHaveLength(1);
    expect((await draw(4)).status).toBe(200);
  });

  it("ignores a repeated tap", async () => {
    roster(4);
    expect((await draw(4)).status).toBe(200);
    expect((await draw(4)).status).toBe(409);
    expect(fake.db.tables.players.filter((p) => p.team_id)).toHaveLength(1);
  });
});

describe("character claims (one device per character)", () => {
  const P2 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const phoneA = "device-a-0123456789abcdef";
  const phoneB = "device-b-0123456789abcdef";

  function claim(playerId: string, deviceToken: string, eventId = EVENT_A, extra: Record<string, unknown> = {}) {
    return claimPOST(
      new Request(`http://test/api/events/${eventId}/claim`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId, deviceToken, ...extra }),
      }),
      { params: Promise.resolve({ eventId }) },
    );
  }

  beforeEach(() => {
    fake.db.tables.players.push({ id: P2, event_id: EVENT_A, name: "Ben", emoji: "", claimed_at: null });
    fake.db.tables.player_claims = [];
  });

  it("lets a device claim a free character, idempotently", async () => {
    expect((await claim(PLAYER, phoneA)).status).toBe(200);
    expect((await claim(PLAYER, phoneA)).status).toBe(200);
    expect(fake.db.tables.player_claims).toHaveLength(1);
    expect(fake.db.tables.players[0].claimed_at).toBeTruthy();
    // Only the device's hash is stored, never the token.
    expect(JSON.stringify(fake.db.tables.player_claims)).not.toContain(phoneA);
  });

  it("refuses a character already taken by another device", async () => {
    await claim(PLAYER, phoneA);
    const res = await claim(PLAYER, phoneB);
    expect(res.status).toBe(409);
    expect(fake.db.tables.player_claims).toHaveLength(1);
  });

  it("allows only one character per device and reports the existing pick", async () => {
    await claim(PLAYER, phoneA);
    const res = await claim(P2, phoneA);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ playerId: PLAYER });
  });

  it("ignores smuggled fields and writes nothing but the claim", async () => {
    fake.db.writes = [];
    await claim(PLAYER, phoneA, EVENT_A, { action: "setScore", strokes: 1, team_id: "x", name: "Hacked" });
    expect(fake.db.writes.map((w) => w.table).sort()).toEqual(["audit_log", "player_claims", "players"]);
    expect(fake.db.writes.find((w) => w.table === "players")?.payload).toEqual({ claimed_at: expect.any(String) });
    expect(fake.db.tables.scores).toEqual([]);
  });

  it("rejects players of another event", async () => {
    expect((await claim(PLAYER, phoneA, EVENT_B)).status).toBe(404);
  });

  it("admin can reset a claim so another device can pick it", async () => {
    await claim(PLAYER, phoneA);
    expect((await call(EVENT_A, { action: "releaseClaim", playerId: PLAYER })).status).toBe(401);
    const res = await call(EVENT_A, { action: "releaseClaim", playerId: PLAYER }, { authorization: `Bearer ${tokenA}` });
    expect(res.status).toBe(200);
    expect(fake.db.tables.players[0].claimed_at).toBeNull();
    expect((await claim(PLAYER, phoneB)).status).toBe(200);
  });
});

describe("player photos", () => {
  const data = Buffer.alloc(300, 7).toString("base64");
  const auth = () => ({ authorization: `Bearer ${tokenA}` });

  it("requires the admin token", async () => {
    const res = await call(EVENT_A, { action: "setPlayerPhoto", playerId: PLAYER, mime: "image/jpeg", data });
    expect(res.status).toBe(401);
    expect(fake.db.writes).toEqual([]);
  });

  it("stores the photo and bumps the version; removing resets it", async () => {
    fake.db.tables.players[0].photo_version = 0;
    expect((await call(EVENT_A, { action: "setPlayerPhoto", playerId: PLAYER, mime: "image/jpeg", data }, auth())).status).toBe(200);
    expect(fake.db.tables.player_photos).toMatchObject([{ player_id: PLAYER, mime: "image/jpeg", data }]);
    expect(fake.db.tables.players[0].photo_version).toBe(1);
    expect((await call(EVENT_A, { action: "removePlayerPhoto", playerId: PLAYER }, auth())).status).toBe(200);
    expect(fake.db.tables.player_photos).toEqual([]);
    expect(fake.db.tables.players[0].photo_version).toBe(0);
  });

  it("rejects non-image types and oversized or malformed data", async () => {
    for (const body of [
      { mime: "image/svg+xml", data },
      { mime: "image/jpeg", data: "a".repeat(400_004) },
      { mime: "image/jpeg", data: "<script>alert(1)</script>".repeat(10) },
    ]) {
      expect((await call(EVENT_A, { action: "setPlayerPhoto", playerId: PLAYER, ...body }, auth())).status).toBe(400);
    }
  });
});

describe("bar coordinates", () => {
  const auth = () => ({ authorization: `Bearer ${tokenA}` });

  it("stores coordinates from the map search", async () => {
    const res = await call(EVENT_A, { action: "createBar", name: "Molly", lat: 52.52, lng: 13.405 }, auth());
    expect(res.status).toBe(200);
    expect(fake.db.tables.bars.find((b) => b.name === "Molly")).toMatchObject({ lat: 52.52, lng: 13.405 });
  });

  it("rejects half or out-of-range coordinates", async () => {
    for (const body of [
      { action: "createBar", name: "X", lat: 52.5 },
      { action: "createBar", name: "X", lat: 99, lng: 13 },
      { action: "updateBar", barId: BAR, lng: 13.4 },
      { action: "updateBar", barId: BAR, lat: 52.5, lng: null },
    ]) {
      expect((await call(EVENT_A, body, auth())).status).toBe(400);
    }
  });

  it("can clear coordinates", async () => {
    const res = await call(EVENT_A, { action: "updateBar", barId: BAR, lat: null, lng: null }, auth());
    expect(res.status).toBe(200);
    expect(fake.db.tables.bars[0]).toMatchObject({ lat: null, lng: null });
  });
});

describe("place search proxy", () => {
  function search(body: unknown, headers: Record<string, string> = {}) {
    return placesPOST(
      new Request(`http://test/api/events/${EVENT_A}/places`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ eventId: EVENT_A }) },
    );
  }

  it("is admin-only and never calls out without a valid token", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    expect((await search({ q: "Molly" })).status).toBe(401);
    expect((await search({ q: "Molly" }, { authorization: `Bearer ${tokenB}` })).status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("falls back to Nominatim when Photon fails", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("photon")) throw new Error("timeout");
      return Response.json([{ osm_type: "node", osm_id: 1, lat: "52.5", lon: "13.4", type: "pub", name: "The Pub", address: { city: "Berlin" } }]);
    });
    const res = await search({ q: "fallback test pub" }, { authorization: `Bearer ${tokenA}` });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ data: { results: [{ name: "The Pub", lat: 52.5, lng: 13.4, kind: "pub" }] } });
    expect(spy.mock.calls.map(([u]) => new URL(String(u)).host)).toEqual(["photon.komoot.io", "nominatim.openstreetmap.org"]);
    spy.mockRestore();
  });
});

describe("nearby open bars", () => {
  function nearby(headers: Record<string, string> = {}) {
    return nearbyPOST(
      new Request(`http://test/api/events/${EVENT_A}/nearby-bars`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify({ lat: 52.5, lng: 13.4, timeZone: "Europe/Berlin" }),
      }),
      { params: Promise.resolve({ eventId: EVENT_A }) },
    );
  }

  it("is admin-only and never calls out without a valid token", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    expect((await nearby()).status).toBe(401);
    expect((await nearby({ authorization: `Bearer ${tokenB}` })).status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("returns the nearest bars even when Overpass lists them last", async () => {
    // Farthest first, like an id-ordered response; the fake honors an `out … N` limit as Overpass does.
    const elements = Array.from({ length: 150 }, (_, i) => ({
      type: "node",
      id: i + 1,
      lat: 52.5 + (150 - i) * 0.0001,
      lon: 13.4,
      tags: { name: `Bar ${150 - i}`, amenity: "bar", opening_hours: "24/7" },
    }));
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const limit = /out [a-z ]*(\d+);/.exec((init?.body as URLSearchParams).get("data") ?? "")?.[1];
      return Response.json({ elements: limit ? elements.slice(0, Number(limit)) : elements });
    });
    const res = await nearby({ authorization: `Bearer ${tokenA}` });
    expect(res.status).toBe(200);
    const { data } = (await res.json()) as { data: { results: { name: string }[] } };
    expect(data.results.map((r) => r.name)).toEqual(Array.from({ length: 50 }, (_, i) => `Bar ${i + 1}`));
    spy.mockRestore();
  });
});

describe("deleting an event", () => {
  it("requires the admin token of that event", async () => {
    expect((await call(EVENT_A, { action: "deleteEvent", confirmCode: "ABC234" })).status).toBe(401);
    expect((await call(EVENT_A, { action: "deleteEvent", confirmCode: "ABC234" }, { authorization: `Bearer ${tokenB}` })).status).toBe(403);
    expect(fake.db.tables.events).toHaveLength(2);
  });

  it("requires the matching join code, then deletes (also when finished)", async () => {
    fake.db.tables.events[0].join_code = "ABC234";
    fake.db.tables.events[0].status = "finished";
    const auth = { authorization: `Bearer ${tokenA}` };
    expect((await call(EVENT_A, { action: "deleteEvent", confirmCode: "WRONG1" }, auth)).status).toBe(400);
    expect(fake.db.tables.events).toHaveLength(2);
    expect((await call(EVENT_A, { action: "deleteEvent", confirmCode: "abc234" }, auth)).status).toBe(200);
    expect(fake.db.tables.events.map((e) => e.id)).toEqual([EVENT_B]);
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
