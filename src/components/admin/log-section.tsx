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
  const player = (id: unknown) => snap.players.find((p) => p.id === id)?.name ?? "gelöschter Spieler";
  const bar = (id: unknown) => snap.bars.find((b) => b.id === id)?.name ?? "gelöschte Bar";
  const team = (id: unknown) => snap.teams.find((t) => t.id === id)?.name ?? "gelöschtes Team";
  const name = (o: Json) => (o?.name as string | undefined) ?? "";

  switch (row.action) {
    case "setScore": {
      const [barId, playerId] = (row.entity_id ?? ":").split(":");
      const from = before?.strokes ?? "–";
      const to = after?.strokes ?? "–";
      return `Score ${player(playerId)} @ ${bar(barId)}: ${from} → ${to}`;
    }
    case "addPenalty": {
      const target = after?.player_id ? player(after.player_id) : team(after?.team_id);
      return `${after?.label} ${formatStrokesDelta(Number(after?.strokes))} für ${target}${after?.note ? ` (${after.note})` : ""}`;
    }
    case "deletePenalty":
      return `Entfernt: ${before?.label} ${formatStrokesDelta(Number(before?.strokes))} (${before?.player_id ? player(before.player_id) : team(before?.team_id)})`;
    case "setStatus":
      return `Status: ${before?.status} → ${after?.status}`;
    case "setCurrentBar":
      return `Aktuelle Bar: ${after?.current_bar_id ? bar(after.current_bar_id) : "keine"}`;
    case "createPlayer":
    case "selfJoin":
      return `${row.action === "selfJoin" ? "Beigetreten" : "Spieler angelegt"}: ${name(after)}`;
    case "updatePlayer":
      return `Spieler geändert: ${name(before)}`;
    case "deletePlayer":
      return `Spieler gelöscht: ${name(before)}`;
    case "createTeam":
      return `Team angelegt: ${name(after)}`;
    case "updateTeam":
      return `Team umbenannt: ${name(before)} → ${name(after)}`;
    case "deleteTeam":
      return `Team gelöscht: ${name(before)}`;
    case "drawTeams":
      return "Teams ausgelost";
    case "createBar":
      return `Bar angelegt: ${name(after)}`;
    case "updateBar":
      return `Bar geändert: ${bar(row.entity_id)}`;
    case "deleteBar":
      return `Bar gelöscht: ${name(before)}`;
    case "moveBar":
      return `Reihenfolge geändert: ${bar(row.entity_id)}`;
    case "createPenaltyType":
      return `Katalog: ${name(after)} angelegt`;
    case "updatePenaltyType":
      return `Katalog: ${name(before)} geändert`;
    case "deletePenaltyType":
      return `Katalog: ${name(before)} gelöscht`;
    case "updateEvent":
      return `Event-Einstellungen geändert (${Object.keys(after ?? {}).join(", ")})`;
    case "createEvent":
      return "Event erstellt";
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
      <SectionTitle action={<Button variant="ghost" className="-mr-3 min-h-10" onClick={() => void load()}>Aktualisieren</Button>}>
        Änderungsprotokoll
      </SectionTitle>
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      {rows === null ? (
        <p className="text-sm text-muted">Lädt…</p>
      ) : rows.length === 0 ? (
        <Empty>Noch keine Änderungen.</Empty>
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
      <p className="mt-2 text-xs text-faint">Jede Änderung durch den Admin wird hier mit Zeitstempel protokolliert.</p>
    </div>
  );
}
