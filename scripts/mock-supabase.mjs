#!/usr/bin/env node
/**
 * DEV ONLY: a tiny stand-in for Supabase's REST API (PostgREST subset used by
 * this app), backed by PGlite running the real migrations. Lets you click
 * through the app locally without a Supabase project or Docker.
 *
 * Limitations: no realtime websocket (the app falls back to refetching), and
 * API keys are NOT checked, so it does not enforce RLS. RLS is proven by
 * `npm test` instead. Never expose this server to a network.
 *
 *   npm run mock:supabase          # listens on http://127.0.0.1:54321
 *   .env.local: NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
 *               NEXT_PUBLIC_SUPABASE_ANON_KEY=mock  SUPABASE_SERVICE_ROLE_KEY=mock
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 54321);
const DATA_DIR = join(process.cwd(), ".pglite-dev");
const MIGRATIONS = join(process.cwd(), "supabase", "migrations");
const IDENT = /^[a-z_][a-z0-9_]*$/;

const fresh = !existsSync(DATA_DIR);
// Return DATE columns as "YYYY-MM-DD" strings like PostgREST does (not JS Date objects).
const db = new PGlite(DATA_DIR, { parsers: { 1082: (v) => v } });
if (fresh) {
  await db.exec(`
    create role anon nologin noinherit;
    create role authenticated nologin noinherit;
    create role service_role nologin noinherit bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    create publication supabase_realtime;
  `);
  console.log("mock-supabase: fresh database created in .pglite-dev");
}

// Track applied migrations (outside the public schema) so new files apply on restart.
await db.exec("create schema if not exists mock_meta; create table if not exists mock_meta.migrations (name text primary key)");
const files = readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql")).sort();
const applied = new Set((await db.query("select name from mock_meta.migrations")).rows.map((r) => r.name));
if (!fresh && applied.size === 0) {
  // Database created before tracking existed: the initial schema is already there.
  await db.query("insert into mock_meta.migrations (name) values ($1)", [files[0]]);
  applied.add(files[0]);
}
for (const f of files) {
  if (applied.has(f)) continue;
  await db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
  await db.query("insert into mock_meta.migrations (name) values ($1)", [f]);
  console.log(`mock-supabase: applied ${f}`);
}

const ident = (s) => {
  if (!IDENT.test(s)) throw Object.assign(new Error(`bad identifier ${s}`), { code: "PGRST100" });
  return `"${s}"`;
};

const toParam = (v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v);

function parseQuery(url) {
  const filters = [];
  let order = [];
  let limit = null;
  let select = "*";
  let onConflict = null;
  for (const [key, value] of url.searchParams) {
    if (key === "select") select = value;
    else if (key === "order") order = value.split(",").filter(Boolean);
    else if (key === "limit") limit = Number(value);
    else if (key === "on_conflict") onConflict = value.split(",");
    else if (key === "columns" || key === "offset") continue;
    else {
      const dot = value.indexOf(".");
      filters.push({ col: key, op: value.slice(0, dot), val: value.slice(dot + 1) });
    }
  }
  return { filters, order, limit, select, onConflict };
}

function whereClause(filters, params) {
  if (!filters.length) return "";
  const parts = filters.map(({ col, op, val }) => {
    if (op === "is") return `${ident(col)} is ${val === "null" ? "null" : val === "true" ? "true" : "false"}`;
    params.push(val);
    const ops = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };
    if (!ops[op]) throw Object.assign(new Error(`unsupported op ${op}`), { code: "PGRST100" });
    return `${ident(col)} ${ops[op]} $${params.length}`;
  });
  return ` where ${parts.join(" and ")}`;
}

function selectList(select) {
  const cols = select.split(",").map((c) => c.trim()).filter(Boolean);
  if (cols.length === 0 || cols.includes("*")) return "*";
  return cols.map(ident).join(", ");
}

function orderClause(order) {
  if (!order.length) return "";
  return ` order by ${order
    .map((o) => {
      const [col, dir = "asc"] = o.split(".");
      return `${ident(col)} ${dir === "desc" ? "desc" : "asc"}`;
    })
    .join(", ")}`;
}

async function handle(req, body) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const match = /^\/rest\/v1\/([a-z_]+)$/.exec(url.pathname);
  if (!match) return { status: 404, body: { message: "not found" } };
  const table = ident(match[1]);
  const q = parseQuery(url);
  const prefer = req.headers["prefer"] ?? "";
  const wantObject = (req.headers["accept"] ?? "").includes("vnd.pgrst.object");
  const returning = prefer.includes("return=representation");
  const params = [];
  let rows = [];
  let count = null;

  if (req.method === "GET" || req.method === "HEAD") {
    const where = whereClause(q.filters, params);
    const sql = `select ${selectList(q.select)} from ${table}${where}${orderClause(q.order)}${q.limit ? ` limit ${Number(q.limit)}` : ""}`;
    rows = (await db.query(sql, params)).rows;
    if (prefer.includes("count=exact")) {
      count = (await db.query(`select count(*)::int as n from ${table}${where}`, params)).rows[0].n;
    }
  } else if (req.method === "POST") {
    const items = Array.isArray(body) ? body : [body];
    const cols = [...new Set(items.flatMap((i) => Object.keys(i)))];
    const values = items.map((item) => `(${cols.map((c) => (c in item ? (params.push(toParam(item[c])), `$${params.length}`) : "default")).join(", ")})`);
    let sql = `insert into ${table} (${cols.map(ident).join(", ")}) values ${values.join(", ")}`;
    if (prefer.includes("resolution=")) {
      const target = (q.onConflict ?? ["id"]).map(ident).join(", ");
      sql += prefer.includes("ignore-duplicates")
        ? ` on conflict (${target}) do nothing`
        : ` on conflict (${target}) do update set ${cols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}`;
    }
    rows = (await db.query(`${sql} returning *`, params)).rows;
  } else if (req.method === "PATCH") {
    const sets = Object.entries(body).map(([c, v]) => (params.push(toParam(v)), `${ident(c)} = $${params.length}`));
    rows = (await db.query(`update ${table} set ${sets.join(", ")}${whereClause(q.filters, params)} returning *`, params)).rows;
  } else if (req.method === "DELETE") {
    rows = (await db.query(`delete from ${table}${whereClause(q.filters, params)} returning *`, params)).rows;
  } else {
    return { status: 405, body: { message: "method not allowed" } };
  }

  const headers = {};
  if (count !== null) headers["content-range"] = `0-${Math.max(0, rows.length - 1)}/${count}`;
  if (req.method === "HEAD") return { status: 200, headers, body: null };
  if (req.method !== "GET" && !returning) return { status: 204, headers, body: null };
  if (wantObject) {
    if (rows.length !== 1) {
      return { status: 406, headers, body: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `${rows.length} rows` } };
    }
    return { status: 200, headers, body: rows[0] };
  }
  return { status: req.method === "POST" ? 201 : 200, headers, body: rows };
}

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,HEAD,POST,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "content-range",
};

createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors).end();
    return;
  }
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", async () => {
    try {
      const out = await handle(req, raw ? JSON.parse(raw) : null);
      res.writeHead(out.status, { ...cors, "content-type": "application/json", ...out.headers });
      res.end(out.body === null ? undefined : JSON.stringify(out.body));
    } catch (err) {
      const status = err.code === "23505" ? 409 : err.code?.startsWith("PGRST") ? 400 : 400;
      res.writeHead(status, { ...cors, "content-type": "application/json" });
      res.end(JSON.stringify({ code: err.code ?? "XX000", message: err.message, details: null, hint: null }));
    }
  });
}).listen(PORT, "127.0.0.1", () => console.log(`mock-supabase: http://127.0.0.1:${PORT} (dev only, no auth, no realtime)`));
