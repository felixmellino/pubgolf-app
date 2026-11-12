/**
 * Runs public/sw.js in a sandbox with fake caches/fetch to verify the
 * offline strategy: pages fall back to cache, the API and the admin link
 * are never intercepted or cached.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

const ORIGIN = "https://pubgolf.test";
const SOURCE = readFileSync(join(__dirname, "..", "public", "sw.js"), "utf8");

interface FakeResponse {
  ok: boolean;
  type: string;
  body: string;
  clone(): FakeResponse;
}
const res = (body: string): FakeResponse => ({ ok: true, type: "basic", body, clone: () => res(body) });
const keyOf = (r: string | { url: string }) => (typeof r === "string" ? new URL(r, ORIGIN).href : r.url);

let handlers: Record<string, (e: unknown) => void>;
let stores: Map<string, Map<string, FakeResponse>>;
let online: boolean;
let fetched: string[];

function setup() {
  handlers = {};
  stores = new Map();
  online = true;
  fetched = [];
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        put: async (req: string | { url: string }, r: FakeResponse) => void store.set(keyOf(req), r),
        addAll: async (urls: string[]) => urls.forEach((u) => store.set(keyOf(u), res(`precached ${u}`))),
        keys: async () => [...store.keys()].map((url) => ({ url })),
      };
    },
    match: async (req: string | { url: string }) => {
      for (const store of stores.values()) {
        const hit = store.get(keyOf(req));
        if (hit) return hit;
      }
      return undefined;
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const fetch = async (req: { url: string }) => {
    fetched.push(req.url);
    if (!online) throw new TypeError("Failed to fetch");
    return res(`network ${new URL(req.url).pathname}`);
  };
  runInNewContext(SOURCE, { self, caches, fetch, URL, Promise, console });
}

/** Dispatches a fetch event; returns the response, or "passthrough" if the SW didn't intercept. */
async function dispatch(path: string, init: { method?: string; mode?: string } = {}) {
  let responded: Promise<FakeResponse> | null = null;
  handlers.fetch({
    request: { url: `${ORIGIN}${path}`, method: init.method ?? "GET", mode: init.mode ?? "cors" },
    respondWith: (p: Promise<FakeResponse>) => (responded = p),
  });
  return responded ? await responded : "passthrough";
}

async function install() {
  let done: Promise<unknown> = Promise.resolve();
  handlers.install({ waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
}

beforeEach(setup);

describe("service worker", () => {
  it("precaches the app shell on install", async () => {
    await install();
    expect(await dispatch("/", { mode: "navigate" })).toMatchObject({ body: "network /" });
    online = false;
    expect(await dispatch("/", { mode: "navigate" })).toMatchObject({ body: "network /" });
  });

  it("serves the last cached copy of a page when offline", async () => {
    await dispatch("/e/ABC234", { mode: "navigate" });
    online = false;
    expect(await dispatch("/e/ABC234", { mode: "navigate" })).toMatchObject({ body: "network /e/ABC234" });
  });

  it("falls back to the app shell for unvisited pages when offline", async () => {
    await install();
    online = false;
    expect(await dispatch("/e/NEW123/route", { mode: "navigate" })).toMatchObject({ body: "precached /" });
  });

  it("never intercepts API calls, writes or the admin link", async () => {
    expect(await dispatch("/api/events/x/admin", { method: "POST" })).toBe("passthrough");
    expect(await dispatch("/api/events")).toBe("passthrough");
    expect(await dispatch("/admin?token=secret", { mode: "navigate" })).toBe("passthrough");
    const cachedUrls = [...stores.values()].flatMap((s) => [...s.keys()]);
    expect(cachedUrls.some((u) => u.includes("/api/") || u.includes("token"))).toBe(false);
  });

  it("serves hashed static assets cache-first", async () => {
    await dispatch("/_next/static/chunks/app.js");
    online = false;
    fetched = [];
    expect(await dispatch("/_next/static/chunks/app.js")).toMatchObject({ body: "network /_next/static/chunks/app.js" });
    expect(fetched).toEqual([]);
  });
});
