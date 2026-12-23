"use client";

import { useCallback, useEffect, useState } from "react";
import { formatStrokesDelta, timeOf } from "@/lib/format";
import { getBrowserDb } from "@/lib/supabase-browser";
import type { AuditLogRow, EventSnapshot } from "@/lib/types";
import { useSnapshot } from "../event-provider";
import { Button, Card, Empty, SectionTitle } from "../ui";

type Json = Record<string, unknown> | null;

/** Human-readable German description of an audit entry. */
function describe(row: AuditLogRow, snap: EventSnapshot): string {
  const before = row.before as Json;
  const after = row.after as Json;
  const player = (id: unknown) => snap.players.find((p) => p.id === id)?.name ?? "deleted player";
  const bar = (id: unknown) => snap.bars.find((b) => b.id === id)?.name ?? "deleted bar";
  const team = (id: unknown) => snap.teams.find((t) => t.id === id)?.name ?? "deleted team";
  const name = (o: Json) => (o?.name as string | undefined) ?? "";

  switch (row.action) {
    case "setScore": {
      const [barId, playerId] = (row.entity_id ?? ":").split(":");
      const show = (v: unknown) => (v === 0 ? "not playing" : (v ?? "–"));
      const from = show(before?.strokes);
      const to = show(after?.strokes);
      return `Score ${player(playerId)} @ ${bar(barId)}: ${from} → ${to}`;
    }
    case "addPenalty": {
      const target = after?.player_id ? player(after.player_id) : team(after?.team_id);
      return `${after?.label} ${formatStrokesDelta(Number(after?.strokes))} for ${target}${after?.note ? ` (${after.note})` : ""}`;
    }
    case "deletePenalty":
      return `Entfernt: ${before?.label} ${formatStrokesDelta(Number(before?.strokes))} (${before?.player_id ? player(before.player_id) : team(before?.team_id)})`;
    case "setStatus":
      return `Status: ${before?.status} → ${after?.status}`;
    case "setCurrentBar":
      return `Current bar: ${after?.current_bar_id ? bar(after.current_bar_id) : "none"}`;
    case "createPlayer":
    case "selfJoin":
      return `${row.action === "selfJoin" ? "Joined" : "Player added"}: ${name(after)}`;
    case "updatePlayer":
      return `Player changed: ${name(before)}`;
    case "deletePlayer":
      return `Player deleted: ${name(before)}`;
    case "createTeam":
      return `Team created: ${name(after)}`;
    case "updateTeam":
      return `Team changed: ${name(before)}`;
    case "deleteTeam":
      return `Team deleted: ${name(before)}`;
    case "claimPlayer":
      return `Character picked: ${name(after)}`;
    case "releaseClaim":
      return `Character reset: ${name(before)}`;
    case "setPlayerPhoto":
      return `Photo updated: ${name(before)}`;
    case "removePlayerPhoto":
      return `Photo removed: ${name(before)}`;
    case "drawTeams":
      return "Teams drawn at random";
    case "createBar":
      return `Bar added: ${name(after)}`;
    case "updateBar":
      return `Bar changed: ${bar(row.entity_id)}`;
    case "deleteBar":
      return `Bar deleted: ${name(before)}`;
    case "moveBar":
      return `Order changed: ${bar(row.entity_id)}`;
    case "createPenaltyType":
      return `Katalog: ${name(after)} angelegt`;
    case "updatePenaltyType":
      return `Catalog: ${name(before)} changed`;
    case "deletePenaltyType":
      return `Catalog: ${name(before)} deleted`;
    case "updateEvent":
      return `Event settings changed (${Object.keys(after ?? {}).join(", ")})`;
    case "createEvent":
      return "Event created";
    default:
      return row.action;
  }
}

export function LogSection() {
  const snap = useSnapshot();
  const eventId = snap.event.id;
  const [rows, setRows] = useState<AuditLogRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await getBrowserDb()
      .from("audit_log")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (err) setError(err.message);
    else {
      setRows((data as AuditLogRow[]) ?? []);
      setError(null);
    }
  }, [eventId]);

  // Reload whenever the event data changes (every write also writes the log).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!cancelled) await load();
    })();
    return () => {
      cancelled = true;
    };
  }, [load, snap]);

  return (
    <div>
      <SectionTitle action={<Button variant="ghost" className="-mr-3 min-h-10" onClick={() => void load()}>Refresh</Button>}>
        Change log
      </SectionTitle>
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      {rows === null ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <Empty>No changes yet.</Empty>
      ) : (
        <Card className="divide-y divide-line">
          {rows.map((r) => (
            <div key={r.id} className="flex gap-3 px-4 py-2.5 text-sm">
              <span className="tabular shrink-0 text-xs leading-5 text-faint">{timeOf(r.created_at)}</span>
              <span className="min-w-0 leading-5">{describe(r, snap)}</span>
            </div>
          ))}
        </Card>
      )}
      <p className="mt-2 text-xs text-faint">Every change by the admin is logged here with a timestamp.</p>
    </div>
  );
}
