/**
 * Proves at the database level that clients (Supabase roles `anon` and
 * `authenticated`) can read but never write, and can never see admin token
 * hashes. Runs the real migration SQL against an in-process Postgres (PGlite)
 * that emulates Supabase's default role setup and grants.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS_DIR = join(__dirname, "..", "supabase", "migrations");

// Mirrors what a fresh Supabase project provides before user migrations run:
// client roles, a bypass-RLS service role, permissive default grants (Supabase
// grants ALL on new public tables to anon/authenticated) and the realtime publication.
const SUPABASE_BOOTSTRAP = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

const CLIENT_ROLES = ["anon", "authenticated"] as const;

let db: PGlite;
const ids = {
  event: "11111111-1111-4111-8111-111111111111",
  team: "22222222-2222-4222-8222-222222222222",
  player: "33333333-3333-4333-8333-333333333333",
  bar: "44444444-4444-4444-8444-444444444444",
  penaltyType: "55555555-5555-4555-8555-555555555555",
};

async function asRole<T>(role: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}

async function expectDenied(role: string, sql: string) {
  await expect(asRole(role, () => db.exec(sql))).rejects.toThrow(
    /permission denied|row-level security/i,
  );
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_BOOTSTRAP);
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }
  // Seed one event as the privileged role (what the server does via service role).
  await db.exec(`
    insert into events (id, name, event_date, join_code) values ('${ids.event}', 'Test', '2026-12-01', 'ABC234');
    insert into event_secrets (event_id, admin_token_hash) values ('${ids.event}', '${"a".repeat(64)}');
    insert into teams (id, event_id, name) values ('${ids.team}', '${ids.event}', 'Team A');
    insert into players (id, event_id, team_id, name) values ('${ids.player}', '${ids.event}', '${ids.team}', 'Alex');
    insert into bars (id, event_id, position, name, par) values ('${ids.bar}', '${ids.event}', 1, 'Bar 1', 3);
    insert into scores (event_id, bar_id, player_id, strokes) values ('${ids.event}', '${ids.bar}', '${ids.player}', 4);
    insert into penalty_types (id, event_id, name, strokes) values ('${ids.penaltyType}', '${ids.event}', 'Verschüttet', 1);
    insert into penalty_log (event_id, player_id, label, strokes) values ('${ids.event}', '${ids.player}', 'Verschüttet', 1);
    insert into audit_log (event_id, action, entity) values ('${ids.event}', 'seed', 'event');
  `);
});

afterAll(async () => {
  await db?.close();
});

const READABLE_TABLES = [
  "events",
  "teams",
  "players",
  "bars",
  "scores",
  "penalty_types",
  "penalty_log",
  "audit_log",
];

describe.each(CLIENT_ROLES)("database role %s", (role) => {
  it.each(READABLE_TABLES)("can read %s", async (table) => {
    const res = await asRole(role, () => db.query(`select count(*)::int as n from ${table}`));
    expect((res.rows[0] as { n: number }).n).toBeGreaterThan(0);
  });

  it("cannot read admin token hashes or device claims", async () => {
    await expectDenied(role, "select * from event_secrets");
    await expectDenied(role, "select * from player_claims");
    await expectDenied(role, "select * from player_photos");
  });

  it("cannot change scores (insert, update, delete, upsert)", async () => {
    await expectDenied(
      role,
      `insert into scores (event_id, bar_id, player_id, strokes) values ('${ids.event}', '${ids.bar}', '${ids.player}', 1)
       on conflict (bar_id, player_id) do update set strokes = 1`,
    );
    await expectDenied(role, "update scores set strokes = 1");
    await expectDenied(role, "delete from scores");
    await expectDenied(role, "truncate scores");
  });

  it("cannot write any table", async () => {
    const statements = [
      `insert into events (name, event_date, join_code) values ('X', '2026-01-01', 'ZZZ999')`,
      `update events set status = 'finished'`,
      `delete from events`,
      `insert into event_secrets (event_id, admin_token_hash) values ('${ids.event}', '${"b".repeat(64)}')`,
      `update event_secrets set admin_token_hash = '${"b".repeat(64)}'`,
      `insert into teams (event_id, name) values ('${ids.event}', 'Hack')`,
      `update teams set name = 'Hack'`,
      `delete from teams`,
      `insert into players (event_id, name) values ('${ids.event}', 'Hacker')`,
      `update players set name = 'Hack'`,
      `delete from players`,
      `insert into bars (event_id, position, name) values ('${ids.event}', 9, 'Hack')`,
      `update bars set par = 99`,
      `delete from bars`,
      `insert into penalty_types (event_id, name, strokes) values ('${ids.event}', 'Hack', -5)`,
      `update penalty_types set strokes = -5`,
      `delete from penalty_types`,
      `insert into penalty_log (event_id, player_id, label, strokes) values ('${ids.event}', '${ids.player}', 'Hack', -5)`,
      `update penalty_log set strokes = -5`,
      `delete from penalty_log`,
      `insert into audit_log (event_id, action, entity) values ('${ids.event}', 'hack', 'x')`,
      `delete from audit_log`,
      `insert into player_claims (player_id, event_id, device_hash) values ('${ids.player}', '${ids.event}', '${"d".repeat(64)}')`,
      `update players set claimed_at = now()`,
    ];
    for (const sql of statements) await expectDenied(role, sql);
  });

  it("data is unchanged after all attempts", async () => {
    const res = await db.query<{ strokes: number }>("select strokes from scores");
    expect(res.rows).toEqual([{ strokes: 4 }]);
    const ev = await db.query<{ status: string }>("select status from events");
    expect(ev.rows).toEqual([{ status: "setup" }]);
  });
});

describe("schema guarantees", () => {
  it("every public table has RLS enabled", async () => {
    const res = await db.query<{ relname: string }>(`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    expect(res.rows).toEqual([]);
  });

  it("no policy grants anything but SELECT", async () => {
    const res = await db.query<{ tablename: string; cmd: string }>(
      `select tablename, cmd from pg_policies where schemaname = 'public' and cmd <> 'SELECT'`,
    );
    expect(res.rows).toEqual([]);
  });

  it("accepts 0 as \"not playing\" but nothing outside 0–20", async () => {
    const set = (n: number) => asRole("service_role", () => db.exec(`update scores set strokes = ${n} where player_id = '${ids.player}'`));
    await set(0);
    await expect(set(-1)).rejects.toThrow();
    await expect(set(21)).rejects.toThrow();
    await set(4);
  });

  it("client roles hold no write privilege on any public table", async () => {
    const res = await db.query<{ grantee: string; table_name: string; privilege_type: string }>(`
      select grantee, table_name, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated')
        and privilege_type <> 'SELECT'`);
    expect(res.rows).toEqual([]);
  });

  it("service role (used only on the server) can write", async () => {
    await asRole("service_role", () =>
      db.exec(`update scores set strokes = 5 where player_id = '${ids.player}'`),
    );
    const res = await db.query<{ strokes: number }>("select strokes from scores");
    expect(res.rows).toEqual([{ strokes: 5 }]);
  });
});

describe("deleting an event", () => {
  it("cascades to every table that belongs to it", async () => {
    await asRole("service_role", () => db.exec(`delete from events where id = '${ids.event}'`));
    for (const table of ["event_secrets", "teams", "players", "bars", "scores", "penalty_types", "penalty_log", "audit_log", "player_claims", "player_photos"]) {
      const res = await db.query<{ n: number }>(`select count(*)::int as n from ${table}`);
      expect([table, res.rows[0].n]).toEqual([table, 0]);
    }
  });
});

describe("project without automatic API grants (newer Supabase default)", () => {
  it("migrations alone give the server write access and clients read-only access", async () => {
    const fresh = new PGlite();
    await fresh.exec(`
      create role anon nologin noinherit;
      create role authenticated nologin noinherit;
      create role service_role nologin noinherit bypassrls;
      create publication supabase_realtime;
    `);
    for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()) {
      await fresh.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
    }
    await fresh.exec("set role service_role");
    await fresh.exec(`insert into events (id, name, event_date, join_code) values ('${ids.event}', 'T', '2026-12-01', 'ABC234')`);
    await fresh.exec(`insert into event_secrets (event_id, admin_token_hash) values ('${ids.event}', '${"c".repeat(64)}')`);
    await fresh.exec(`insert into audit_log (event_id, action, entity) values ('${ids.event}', 'x', 'y')`);
    await fresh.exec("reset role");

    await fresh.exec("set role anon");
    const read = await fresh.query<{ n: number }>("select count(*)::int as n from events");
    expect(read.rows[0].n).toBe(1);
    await expect(fresh.exec("select * from event_secrets")).rejects.toThrow(/permission denied/);
    await expect(fresh.exec("update events set name = 'x'")).rejects.toThrow(/permission denied/);
    await fresh.exec("reset role");
    await fresh.close();
  });
});
