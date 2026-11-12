import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventRow, EventSnapshot } from "./types";

export class NotFoundError extends Error {}

export async function findEventByCode(db: SupabaseClient, code: string): Promise<EventRow> {
  const { data, error } = await db.from("events").select("*").eq("join_code", code.toUpperCase()).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new NotFoundError("Event nicht gefunden");
  return data as EventRow;
}

/** Loads everything the UI needs for one event. Small enough to refetch on every change. */
export async function loadSnapshot(db: SupabaseClient, code: string): Promise<EventSnapshot> {
  const event = await findEventByCode(db, code);
  const id = event.id;
  const [teams, players, bars, scores, penaltyTypes, penaltyLog] = await Promise.all([
    db.from("teams").select("*").eq("event_id", id).order("sort_order").order("created_at"),
    db.from("players").select("*").eq("event_id", id).order("created_at"),
    db.from("bars").select("*").eq("event_id", id).order("position"),
    db.from("scores").select("*").eq("event_id", id),
    db.from("penalty_types").select("*").eq("event_id", id).order("sort_order").order("created_at"),
    db.from("penalty_log").select("*").eq("event_id", id).order("created_at", { ascending: false }),
  ]);
  for (const r of [teams, players, bars, scores, penaltyTypes, penaltyLog]) {
    if (r.error) throw new Error(r.error.message);
  }
  return {
    event,
    teams: teams.data ?? [],
    players: players.data ?? [],
    bars: bars.data ?? [],
    scores: scores.data ?? [],
    penaltyTypes: penaltyTypes.data ?? [],
    penaltyLog: penaltyLog.data ?? [],
  };
}
