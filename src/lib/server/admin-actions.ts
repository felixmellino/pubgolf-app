import "server-only";
import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { DEFAULT_TEAM_SIZE, MAX_TEAM_SIZE, nextTeamName, openTeam } from "@/lib/draw";
import { TEAM_COLORS, nextTeamColor } from "@/lib/teams";
import type { BarRow, EventRow, PenaltyTypeRow, PlayerRow, TeamRow } from "@/lib/types";
import { HttpError, assertDb } from "./http";

// ---------------------------------------------------------------------------
// Input schemas. Every admin write is one of these actions.
// ---------------------------------------------------------------------------

const id = z.uuid();
const text = (max: number) => z.string().trim().max(max);
const name = (max: number) => z.string().trim().min(1, "Name is required").max(max);
const mapsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https?:\/\//i.test(v), "Link must start with http(s)://");
const emoji = z.string().trim().max(8);
const teamColor = z.enum(TEAM_COLORS);
const playerIds = z.array(id).max(100);
/** 0 = not playing at this bar (excluded from the team average). */
const strokes = z.number().int().min(0).max(20);
const penaltyStrokes = z
  .number()
  .int()
  .min(-10)
  .max(10)
  .refine((v) => v !== 0, "Value must not be 0");

const barBase = z.object({
  name: name(60),
  address: text(200),
  maps_url: mapsUrl,
  par: z.number().int().min(1).max(20),
  drink: text(60),
  note: text(300),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
});

export const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("updateEvent"),
    name: name(80).optional(),
    event_date: z.iso.date().optional(),
  }),
  z.object({ action: z.literal("setStatus"), status: z.enum(["setup", "live", "finished"]) }),
  /** Permanently deletes the event and everything in it. Requires typing the join code. */
  z.object({ action: z.literal("deleteEvent"), confirmCode: z.string().trim().max(20) }),
  z.object({ action: z.literal("setCurrentBar"), barId: id.nullable() }),

  z.object({ action: z.literal("createTeam"), name: name(40), color: teamColor.optional(), playerIds: playerIds.optional() }),
  z.object({
    action: z.literal("updateTeam"),
    teamId: id,
    name: name(40).optional(),
    color: teamColor.optional(),
    /** Full member list: listed players join this team (leaving their old one), others leave it. */
    playerIds: playerIds.optional(),
  }),
  z.object({ action: z.literal("deleteTeam"), teamId: id }),
  /** Draws one random player without a team into the next free place. `undrawn` = how many the caller still sees. */
  z.object({
    action: z.literal("drawPlayer"),
    undrawn: z.number().int().min(1),
    size: z.number().int().min(2).max(MAX_TEAM_SIZE).default(DEFAULT_TEAM_SIZE),
  }),
  /** Removes all teams so they can be drawn again. Players and their scores stay. */
  z.object({ action: z.literal("resetTeams") }),

  z.object({
    action: z.literal("createPlayer"),
    name: name(30),
    emoji: emoji.default(""),
    teamId: id.nullable().default(null),
  }),
  z.object({
    action: z.literal("updatePlayer"),
    playerId: id,
    name: name(30).optional(),
    emoji: emoji.optional(),
    teamId: id.nullable().optional(),
  }),
  z.object({ action: z.literal("deletePlayer"), playerId: id }),
  z.object({
    action: z.literal("setPlayerPhoto"),
    playerId: id,
    mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
    /** Base64 image data (the client resizes to ~320px before upload). */
    data: z.string().min(100).max(400_000).regex(/^[A-Za-z0-9+/]+={0,2}$/, "Invalid image data"),
  }),
  z.object({ action: z.literal("removePlayerPhoto"), playerId: id }),
  /** Frees a character so another (or a new) device can pick it. */
  z.object({ action: z.literal("releaseClaim"), playerId: id }),

  barBase
    .extend({
      action: z.literal("createBar"),
      address: barBase.shape.address.default(""),
      maps_url: barBase.shape.maps_url.default(""),
      par: barBase.shape.par.default(3),
      drink: barBase.shape.drink.default(""),
      note: barBase.shape.note.default(""),
      lat: barBase.shape.lat.default(null),
      lng: barBase.shape.lng.default(null),
      placement: z.enum(["next", "end"]).default("end"),
    })
    .refine((b) => (b.lat === null) === (b.lng === null), "Set both coordinates or none"),
  barBase.partial().extend({ action: z.literal("updateBar"), barId: id }),
  z.object({ action: z.literal("deleteBar"), barId: id }),
  z.object({ action: z.literal("moveBar"), barId: id, direction: z.enum(["up", "down"]) }),

  z.object({ action: z.literal("setScore"), barId: id, playerId: id, strokes: strokes.nullable() }),

  z.object({
    action: z.literal("createPenaltyType"),
    name: name(60),
    strokes: penaltyStrokes,
    description: text(200).default(""),
  }),
  z.object({
    action: z.literal("updatePenaltyType"),
    penaltyTypeId: id,
    name: name(60).optional(),
    strokes: penaltyStrokes.optional(),
    description: text(200).optional(),
  }),
  z.object({ action: z.literal("deletePenaltyType"), penaltyTypeId: id }),

  z.object({
    action: z.literal("addPenalty"),
    /** Client-generated id so retries from the offline queue are idempotent. */
    id,
    penaltyTypeId: id.nullable().default(null),
    playerId: id.nullable().default(null),
    teamId: id.nullable().default(null),
    barId: id.nullable().default(null),
    label: name(60).optional(),
    strokes: penaltyStrokes.optional(),
    note: text(200).default(""),
  }),
  z.object({ action: z.literal("deletePenalty"), penaltyId: id }),
]);

export type AdminAction = z.infer<typeof adminActionSchema>;
export type AdminActionInput = z.input<typeof adminActionSchema>;

/** Field actions the offline queue may buffer and replay. */
export const QUEUEABLE_ACTIONS = new Set<AdminAction["action"]>([
  "setScore",
  "addPenalty",
  "deletePenalty",
  "setCurrentBar",
]);

export function parseAdminAction(input: unknown): AdminAction {
  const result = adminActionSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, issue ? `${issue.path.join(".") || "Input"}: ${issue.message}` : "Invalid input");
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

type Db = SupabaseClient;

async function loadEvent(db: Db, eventId: string): Promise<EventRow> {
  const { data, error } = await db.from("events").select("*").eq("id", eventId).maybeSingle();
  assertDb(error);
  if (!data) throw new HttpError(404, "Event not found");
  return data as EventRow;
}

/** Loads a row of `table` that must belong to `eventId`; 404 otherwise. */
async function loadOwned<T>(db: Db, table: string, eventId: string, rowId: string): Promise<T> {
  const { data, error } = await db.from(table).select("*").eq("id", rowId).eq("event_id", eventId).maybeSingle();
  assertDb(error);
  if (!data) throw new HttpError(404, "Entry not found");
  return data as T;
}

async function audit(
  db: Db,
  eventId: string,
  action: string,
  entity: string,
  entityId: string | null,
  before: unknown,
  after: unknown,
): Promise<void> {
  const { error } = await db.from("audit_log").insert({
    event_id: eventId,
    action,
    entity,
    entity_id: entityId,
    before: before ?? null,
    after: after ?? null,
  });
  // Audit failures must not silently pass, but the write already happened; log loudly.
  if (error) console.error("audit_log insert failed", error);
}

function pick<T extends object>(obj: T, keys: (keyof T)[]): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

/** Makes `ids` exactly the members of `teamId`. All ids must belong to the event. */
async function setTeamMembers(db: Db, eventId: string, teamId: string, ids: string[]): Promise<void> {
  const { data, error } = await db.from("players").select("id, team_id").eq("event_id", eventId);
  assertDb(error);
  const players = (data ?? []) as { id: string; team_id: string | null }[];
  const known = new Set(players.map((p) => p.id));
  if (ids.some((pid) => !known.has(pid))) throw new HttpError(404, "Player not found");
  const wanted = new Set(ids);
  for (const p of players) {
    const target = wanted.has(p.id) ? teamId : p.team_id === teamId ? null : p.team_id;
    if (target === p.team_id) continue;
    const { error: e } = await db.from("players").update({ team_id: target }).eq("id", p.id).eq("event_id", eventId);
    assertDb(e);
  }
}

/** 32 unpredictable but repeatable bytes for one draw. */
function drawBytes(secret: string, state: (string | number)[]): Buffer {
  return createHmac("sha256", secret).update(state.join("|")).digest();
}

function uuidFrom(bytes: Buffer): string {
  const b = Buffer.from(bytes.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return b.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

export async function executeAdminAction(db: Db, eventId: string, a: AdminAction): Promise<unknown> {
  const event = await loadEvent(db, eventId);

  if (a.action === "deleteEvent") {
    if (a.confirmCode.toUpperCase() !== event.join_code) throw new HttpError(400, "Join code doesn't match");
    // Cascades to secrets, teams, players, bars, scores, penalties, claims, photos and the audit log.
    const { error } = await db.from("events").delete().eq("id", eventId);
    assertDb(error);
    return null;
  }

  // A finished event is a read-only archive; only reopening is allowed.
  if (event.status === "finished" && !(a.action === "setStatus" && a.status !== "finished")) {
    throw new HttpError(409, "The event has finished. Reopen it to make changes.");
  }

  switch (a.action) {
    case "updateEvent": {
      const patch = pick(a, ["name", "event_date"]);
      if (Object.keys(patch).length === 0) return null;
      const { error } = await db.from("events").update(patch).eq("id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "event", eventId, pick(event, Object.keys(patch) as (keyof EventRow)[]), patch);
      return null;
    }

    case "setStatus": {
      if (a.status === event.status) return null;
      const now = new Date().toISOString();
      const patch: Partial<EventRow> = { status: a.status };
      if (a.status === "live" && !event.started_at) patch.started_at = now;
      if (a.status === "finished") patch.finished_at = now;
      if (a.status !== "finished") patch.finished_at = null;
      const { error } = await db.from("events").update(patch).eq("id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "event", eventId, { status: event.status }, { status: a.status });
      return null;
    }

    case "setCurrentBar": {
      if (a.barId) await loadOwned(db, "bars", eventId, a.barId);
      const { error } = await db.from("events").update({ current_bar_id: a.barId }).eq("id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "event", eventId, { current_bar_id: event.current_bar_id }, { current_bar_id: a.barId });
      return null;
    }

    case "createTeam": {
      const { data: existing, error: e1 } = await db.from("teams").select("color").eq("event_id", eventId);
      assertDb(e1);
      const used = (existing ?? []).map((t) => t.color as string);
      const { data, error } = await db
        .from("teams")
        .insert({ event_id: eventId, name: a.name, color: a.color ?? nextTeamColor(used), sort_order: used.length })
        .select()
        .single();
      assertDb(error);
      if (a.playerIds) await setTeamMembers(db, eventId, data.id, a.playerIds);
      await audit(db, eventId, a.action, "team", data.id, null, { ...data, playerIds: a.playerIds ?? [] });
      return data;
    }

    case "updateTeam": {
      const before = await loadOwned(db, "teams", eventId, a.teamId);
      const patch = pick(a, ["name", "color"]);
      if (Object.keys(patch).length > 0) {
        const { error } = await db.from("teams").update(patch).eq("id", a.teamId).eq("event_id", eventId);
        assertDb(error);
      }
      if (a.playerIds) await setTeamMembers(db, eventId, a.teamId, a.playerIds);
      await audit(db, eventId, a.action, "team", a.teamId, before, { ...patch, ...(a.playerIds ? { playerIds: a.playerIds } : {}) });
      return null;
    }

    case "deleteTeam": {
      const before = await loadOwned(db, "teams", eventId, a.teamId);
      const { error } = await db.from("teams").delete().eq("id", a.teamId).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "team", a.teamId, before, null);
      return null;
    }

    case "drawPlayer": {
      const [{ data: teamRows, error: e1 }, { data: playerRows, error: e2 }, { data: secret, error: e3 }, { count, error: e4 }] = await Promise.all([
        db.from("teams").select("*").eq("event_id", eventId).order("sort_order"),
        db.from("players").select("id, name, team_id").eq("event_id", eventId),
        db.from("event_secrets").select("admin_token_hash").eq("event_id", eventId).single(),
        db.from("audit_log").select("id", { count: "exact", head: true }).eq("event_id", eventId).eq("action", a.action),
      ]);
      assertDb(e1);
      assertDb(e2);
      assertDb(e3);
      assertDb(e4);
      const teams = (teamRows ?? []) as TeamRow[];
      const players = (playerRows ?? []) as Pick<PlayerRow, "id" | "name" | "team_id">[];
      const undrawn = players.filter((p) => !p.team_id);
      if (undrawn.length === 0) throw new HttpError(409, "Everyone already has a team");
      // A repeated tap or a second admin phone must not draw twice.
      if (undrawn.length !== a.undrawn) throw new HttpError(409, "Already drawn");

      // Chance comes from the event's secret and the current state, so two requests arriving at the
      // same moment draw the same name into the same team instead of two different ones.
      const luck = drawBytes(secret!.admin_token_hash as string, [count ?? 0, ...undrawn.map((p) => p.id).sort()]);
      const player = [...undrawn].sort((x, y) => (x.id < y.id ? -1 : 1))[luck.readUIntBE(0, 6) % undrawn.length];
      let team: Pick<TeamRow, "id" | "name"> | null = openTeam(teams, players, a.size);
      if (!team) {
        const created = {
          id: uuidFrom(luck.subarray(16)),
          event_id: eventId,
          name: nextTeamName(teams.map((t) => t.name)),
          color: nextTeamColor(teams.map((t) => t.color)),
          sort_order: teams.length,
        };
        const { error } = await db.from("teams").upsert(created, { onConflict: "id", ignoreDuplicates: true });
        assertDb(error);
        team = created;
      }
      const { error } = await db.from("players").update({ team_id: team.id }).eq("id", player.id).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "player", player.id, { name: player.name }, { team: team.name });
      return { playerId: player.id, teamId: team.id };
    }

    case "resetTeams": {
      const { data: before, error: e1 } = await db.from("teams").select("id, name").eq("event_id", eventId);
      assertDb(e1);
      const { error: e2 } = await db.from("players").update({ team_id: null }).eq("event_id", eventId);
      assertDb(e2);
      const { error: e3 } = await db.from("teams").delete().eq("event_id", eventId);
      assertDb(e3);
      await audit(db, eventId, a.action, "team", null, before, null);
      return null;
    }

    case "createPlayer": {
      if (a.teamId) await loadOwned(db, "teams", eventId, a.teamId);
      const { data, error } = await db
        .from("players")
        .insert({ event_id: eventId, name: a.name, emoji: a.emoji, team_id: a.teamId })
        .select()
        .single();
      assertDb(error);
      await audit(db, eventId, a.action, "player", data.id, null, data);
      return data;
    }

    case "updatePlayer": {
      const before = await loadOwned(db, "players", eventId, a.playerId);
      if (a.teamId) await loadOwned(db, "teams", eventId, a.teamId);
      const patch: Record<string, unknown> = {};
      if (a.name !== undefined) patch.name = a.name;
      if (a.emoji !== undefined) patch.emoji = a.emoji;
      if (a.teamId !== undefined) patch.team_id = a.teamId;
      if (Object.keys(patch).length === 0) return null;
      const { error } = await db.from("players").update(patch).eq("id", a.playerId).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "player", a.playerId, before, patch);
      return null;
    }

    case "deletePlayer": {
      const before = await loadOwned(db, "players", eventId, a.playerId);
      const { error } = await db.from("players").delete().eq("id", a.playerId).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "player", a.playerId, before, null);
      return null;
    }

    case "setPlayerPhoto": {
      const before = await loadOwned<{ name: string; photo_version: number }>(db, "players", eventId, a.playerId);
      const { error } = await db
        .from("player_photos")
        .upsert(
          { player_id: a.playerId, event_id: eventId, mime: a.mime, data: a.data, updated_at: new Date().toISOString() },
          { onConflict: "player_id" },
        );
      assertDb(error);
      const { error: e2 } = await db
        .from("players")
        .update({ photo_version: (before.photo_version ?? 0) + 1 })
        .eq("id", a.playerId)
        .eq("event_id", eventId);
      assertDb(e2);
      await audit(db, eventId, a.action, "player", a.playerId, { name: before.name }, { photo: true });
      return null;
    }

    case "removePlayerPhoto": {
      const before = await loadOwned<{ name: string }>(db, "players", eventId, a.playerId);
      const { error } = await db.from("player_photos").delete().eq("player_id", a.playerId).eq("event_id", eventId);
      assertDb(error);
      const { error: e2 } = await db.from("players").update({ photo_version: 0 }).eq("id", a.playerId).eq("event_id", eventId);
      assertDb(e2);
      await audit(db, eventId, a.action, "player", a.playerId, { name: before.name }, { photo: false });
      return null;
    }

    case "releaseClaim": {
      const before = await loadOwned<{ name: string }>(db, "players", eventId, a.playerId);
      const { error } = await db.from("player_claims").delete().eq("player_id", a.playerId).eq("event_id", eventId);
      assertDb(error);
      const { error: e2 } = await db.from("players").update({ claimed_at: null }).eq("id", a.playerId).eq("event_id", eventId);
      assertDb(e2);
      await audit(db, eventId, a.action, "player", a.playerId, { name: before.name }, null);
      return null;
    }

    case "createBar": {
      const { data: bars, error: barsError } = await db
        .from("bars")
        .select("id, position")
        .eq("event_id", eventId)
        .order("position");
      assertDb(barsError);
      const existing = (bars ?? []) as Pick<BarRow, "id" | "position">[];
      let position = (existing.at(-1)?.position ?? 0) + 1;

      if (a.placement === "next") {
        const currentIndex = existing.findIndex((bar) => bar.id === event.current_bar_id);
        position = currentIndex >= 0 ? existing[currentIndex].position + 1 : 1;
        // Shift from the end so inserting before the current route tail preserves order.
        for (const bar of [...existing].reverse()) {
          if (bar.position < position) continue;
          const { error } = await db.from("bars").update({ position: bar.position + 1 }).eq("id", bar.id).eq("event_id", eventId);
          assertDb(error);
        }
      }

      const fields = pick(a, ["name", "address", "maps_url", "par", "drink", "note", "lat", "lng"]);
      const { data, error } = await db
        .from("bars")
        .insert({ ...fields, event_id: eventId, position })
        .select()
        .single();
      assertDb(error);
      // First bar becomes the current one automatically.
      if (!event.current_bar_id) await db.from("events").update({ current_bar_id: data.id }).eq("id", eventId);
      await audit(db, eventId, a.action, "bar", data.id, null, data);
      return data;
    }

    case "updateBar": {
      const before = await loadOwned<BarRow>(db, "bars", eventId, a.barId);
      if ((a.lat === undefined) !== (a.lng === undefined) || (a.lat === null) !== (a.lng === null)) {
        throw new HttpError(400, "Set both coordinates or none");
      }
      const patch = pick(a, ["name", "address", "maps_url", "par", "drink", "note", "lat", "lng"]);
      if (Object.keys(patch).length === 0) return null;
      const { error } = await db.from("bars").update(patch).eq("id", a.barId).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "bar", a.barId, pick(before, Object.keys(patch) as (keyof BarRow)[]), patch);
      return null;
    }

    case "deleteBar": {
      const before = await loadOwned(db, "bars", eventId, a.barId);
      const { error } = await db.from("bars").delete().eq("id", a.barId).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "bar", a.barId, before, null);
      return null;
    }

    case "moveBar": {
      const { data: bars, error } = await db
        .from("bars")
        .select("id, position")
        .eq("event_id", eventId)
        .order("position");
      assertDb(error);
      const list = (bars ?? []) as Pick<BarRow, "id" | "position">[];
      const i = list.findIndex((b) => b.id === a.barId);
      if (i < 0) throw new HttpError(404, "Bar not found");
      const j = a.direction === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return null;
      [list[i], list[j]] = [list[j], list[i]];
      // Renumber densely 1..n so positions stay clean after deletes.
      for (const [idx, bar] of list.entries()) {
        if (bar.position === idx + 1) continue;
        const { error: e } = await db.from("bars").update({ position: idx + 1 }).eq("id", bar.id).eq("event_id", eventId);
        assertDb(e);
      }
      await audit(db, eventId, a.action, "bar", a.barId, { index: i }, { index: j });
      return null;
    }

    case "setScore": {
      await Promise.all([loadOwned(db, "bars", eventId, a.barId), loadOwned(db, "players", eventId, a.playerId)]);
      const { data: before } = await db
        .from("scores")
        .select("strokes")
        .eq("bar_id", a.barId)
        .eq("player_id", a.playerId)
        .maybeSingle();
      const prev = (before?.strokes as number | undefined) ?? null;
      if (prev === a.strokes) return null;
      if (a.strokes === null) {
        const { error } = await db.from("scores").delete().eq("bar_id", a.barId).eq("player_id", a.playerId).eq("event_id", eventId);
        assertDb(error);
      } else {
        const { error } = await db.from("scores").upsert(
          {
            event_id: eventId,
            bar_id: a.barId,
            player_id: a.playerId,
            strokes: a.strokes,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "bar_id,player_id" },
        );
        assertDb(error);
      }
      await audit(db, eventId, a.action, "score", `${a.barId}:${a.playerId}`, { strokes: prev }, { strokes: a.strokes });
      return null;
    }

    case "createPenaltyType": {
      const { count } = await db.from("penalty_types").select("id", { count: "exact", head: true }).eq("event_id", eventId);
      const { data, error } = await db
        .from("penalty_types")
        .insert({ event_id: eventId, name: a.name, strokes: a.strokes, description: a.description, sort_order: count ?? 0 })
        .select()
        .single();
      assertDb(error);
      await audit(db, eventId, a.action, "penalty_type", data.id, null, data);
      return data;
    }

    case "updatePenaltyType": {
      const before = await loadOwned<PenaltyTypeRow>(db, "penalty_types", eventId, a.penaltyTypeId);
      const patch = pick(a, ["name", "strokes", "description"]);
      if (Object.keys(patch).length === 0) return null;
      const { error } = await db.from("penalty_types").update(patch).eq("id", a.penaltyTypeId).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "penalty_type", a.penaltyTypeId, before, patch);
      return null;
    }

    case "deletePenaltyType": {
      const before = await loadOwned(db, "penalty_types", eventId, a.penaltyTypeId);
      const { error } = await db.from("penalty_types").delete().eq("id", a.penaltyTypeId).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "penalty_type", a.penaltyTypeId, before, null);
      return null;
    }

    case "addPenalty": {
      if ((a.playerId === null) === (a.teamId === null)) {
        throw new HttpError(400, "Choose exactly one player or one team");
      }
      if (a.playerId) await loadOwned(db, "players", eventId, a.playerId);
      if (a.teamId) await loadOwned(db, "teams", eventId, a.teamId);
      if (a.barId) await loadOwned(db, "bars", eventId, a.barId);

      let label = a.label;
      let value = a.strokes;
      if (a.penaltyTypeId) {
        const type = await loadOwned<PenaltyTypeRow>(db, "penalty_types", eventId, a.penaltyTypeId);
        label ??= type.name;
        value ??= type.strokes;
      }
      if (!label || value === undefined) throw new HttpError(400, "Label and value are required");

      const row = {
        id: a.id,
        event_id: eventId,
        penalty_type_id: a.penaltyTypeId,
        player_id: a.playerId,
        team_id: a.teamId,
        bar_id: a.barId,
        label,
        strokes: value,
        note: a.note,
      };
      // Idempotent: replaying the same client id is a no-op.
      const { data, error } = await db
        .from("penalty_log")
        .upsert(row, { onConflict: "id", ignoreDuplicates: true })
        .select();
      assertDb(error);
      if (data && data.length > 0) await audit(db, eventId, a.action, "penalty", a.id, null, row);
      return null;
    }

    case "deletePenalty": {
      const { data: before, error: e } = await db
        .from("penalty_log")
        .select("*")
        .eq("id", a.penaltyId)
        .eq("event_id", eventId)
        .maybeSingle();
      assertDb(e);
      if (!before) return null; // already gone: idempotent for queue replays
      const { error } = await db.from("penalty_log").delete().eq("id", a.penaltyId).eq("event_id", eventId);
      assertDb(error);
      await audit(db, eventId, a.action, "penalty", a.penaltyId, before, null);
      return null;
    }
  }
}
