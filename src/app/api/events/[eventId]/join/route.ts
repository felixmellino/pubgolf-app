import { z } from "zod";
import { HttpError, UUID_RE, assertDb, jsonOk, readJson, toErrorResponse } from "@/lib/server/http";
import { getAdminDb } from "@/lib/server/supabase-admin";

const MAX_PLAYERS = 100;
const schema = z.object({
  name: z.string().trim().min(1, "Name fehlt").max(30),
  emoji: z.string().trim().max(8).default(""),
});

/**
 * Narrow participant endpoint (SPEC A3): may only add a new player with a
 * name and emoji. If the name exists, nothing is written and that player is
 * returned so the device can remember "this is me".
 */
export async function POST(req: Request, ctx: RouteContext<"/api/events/[eventId]/join">) {
  try {
    const { eventId } = await ctx.params;
    if (!UUID_RE.test(eventId)) throw new HttpError(404, "Event nicht gefunden");
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Ungültige Eingabe");
    const { name, emoji } = parsed.data;

    const db = getAdminDb();
    const { data: event, error } = await db
      .from("events")
      .select("id, status, allow_self_join")
      .eq("id", eventId)
      .maybeSingle();
    assertDb(error);
    if (!event) throw new HttpError(404, "Event nicht gefunden");

    const { data: players, error: pErr } = await db.from("players").select("*").eq("event_id", eventId);
    assertDb(pErr);
    const existing = players?.find((p) => (p.name as string).toLowerCase() === name.toLowerCase());
    if (existing) return jsonOk({ player: existing, created: false });

    if (event.status === "finished") throw new HttpError(409, "Das Event ist bereits beendet");
    if (!event.allow_self_join) throw new HttpError(403, "Neue Spieler trägt nur der Admin ein");
    if ((players?.length ?? 0) >= MAX_PLAYERS) throw new HttpError(409, "Maximale Spielerzahl erreicht");

    const { data: player, error: iErr } = await db
      .from("players")
      .insert({ event_id: eventId, name, emoji })
      .select()
      .single();
    assertDb(iErr);
    await db.from("audit_log").insert({ event_id: eventId, action: "selfJoin", entity: "player", entity_id: player.id, after: player });
    return jsonOk({ player, created: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
