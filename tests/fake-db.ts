/**
 * Minimal in-memory stand-in for the subset of the supabase-js query builder
 * used by the server code. Records every write so tests can assert that
 * unauthorized requests never reach the database.
 */
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
type Op = "select" | "insert" | "update" | "upsert" | "delete";

export interface WriteRecord {
  table: string;
  op: Exclude<Op, "select">;
  payload: unknown;
}

export class FakeDb {
  tables: Record<string, Row[]> = {};
  writes: WriteRecord[] = [];

  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  }

  get client(): SupabaseClient {
    return { from: (table: string) => new Query(this, table) } as unknown as SupabaseClient;
  }
}

class Query implements PromiseLike<{ data: unknown; error: null | { code: string; message: string }; count?: number | null }> {
  private op: Op = "select";
  private filters: [string, unknown][] = [];
  private payload: Row | Row[] | null = null;
  private returning = false;
  private singleMode: "single" | "maybe" | null = null;
  private orderBy: { col: string; asc: boolean } | null = null;
  private limitN: number | null = null;
  private countMode = false;
  private head = false;
  private onConflict: string[] = ["id"];
  private ignoreDuplicates = false;

  constructor(
    private db: FakeDb,
    private table: string,
  ) {}

  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (this.op === "select") this.op = "select";
    else this.returning = true;
    if (opts?.count) this.countMode = true;
    if (opts?.head) this.head = true;
    return this;
  }
  insert(payload: Row | Row[]) {
    this.op = "insert";
    this.payload = payload;
    return this;
  }
  update(payload: Row) {
    this.op = "update";
    this.payload = payload;
    return this;
  }
  upsert(payload: Row | Row[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
    this.op = "upsert";
    this.payload = payload;
    if (opts?.onConflict) this.onConflict = opts.onConflict.split(",");
    this.ignoreDuplicates = !!opts?.ignoreDuplicates;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(col: string, val: unknown) {
    this.filters.push([col, val]);
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, asc: opts?.ascending ?? true };
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  single() {
    this.singleMode = "single";
    return this;
  }
  maybeSingle() {
    this.singleMode = "maybe";
    return this;
  }

  private matches(row: Row) {
    return this.filters.every(([c, v]) => row[c] === v);
  }

  private execute() {
    const rows = this.db.rows(this.table);
    let result: Row[] = [];

    if (this.op !== "select") {
      this.db.writes.push({ table: this.table, op: this.op, payload: this.payload });
    }

    switch (this.op) {
      case "select":
        result = rows.filter((r) => this.matches(r));
        break;
      case "insert": {
        const items = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[];
        result = items.map((item) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...item }));
        rows.push(...result);
        break;
      }
      case "update":
        result = rows.filter((r) => this.matches(r));
        for (const r of result) Object.assign(r, this.payload);
        break;
      case "upsert": {
        const items = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[];
        for (const item of items) {
          const existing = rows.find((r) => this.onConflict.every((c) => r[c] === item[c]));
          if (existing) {
            if (!this.ignoreDuplicates) {
              Object.assign(existing, item);
              result.push(existing);
            }
          } else {
            const row = { id: randomUUID(), created_at: new Date().toISOString(), ...item };
            rows.push(row);
            result.push(row);
          }
        }
        break;
      }
      case "delete":
        result = rows.filter((r) => this.matches(r));
        this.db.tables[this.table] = rows.filter((r) => !this.matches(r));
        break;
    }

    if (this.orderBy) {
      const { col, asc } = this.orderBy;
      result = [...result].sort((a, b) => ((a[col] as number) - (b[col] as number)) * (asc ? 1 : -1));
    }
    if (this.limitN !== null) result = result.slice(0, this.limitN);

    const count = this.countMode ? result.length : null;
    if (this.head) return { data: null, error: null, count };
    if (this.op !== "select" && !this.returning) return { data: null, error: null, count };
    if (this.singleMode) {
      if (this.singleMode === "single" && result.length !== 1) {
        return { data: null, error: { code: "PGRST116", message: "not exactly one row" }, count };
      }
      return { data: result[0] ?? null, error: null, count };
    }
    return { data: result, error: null, count };
  }

  then<R1, R2>(
    onfulfilled?: ((value: ReturnType<Query["execute"]>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve()
      .then(() => this.execute())
      .then(onfulfilled, onrejected);
  }
}
