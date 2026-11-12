import { z } from "zod";
import { HttpError, UUID_RE, assertDb, jsonOk, readJson, toErrorResponse } from "@/lib/server/http";
import { getAdminDb } from "@/lib/server/supabase-admin";
import { hashToken } from "@/lib/server/tokens";

const schema = z.object({
  playerId: z.uuid(),
  /** Random per-device secret kept in the device's localStorage; only its hash is stored. */
  deviceToken: z.string().min(20).max(200),
});

/**
 * The only participant write: claim a free character for this device.
 * - Free player → claimed for this device.
 * - Already claimed by this device → ok (idempotent, used to re-verify).
 * - Claimed by another device, or this device already holds another
 *   player in this event → 409 (with this device's player id, if any).
 * Nothing else can be changed through this endpoint.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/events/[eventId]/claim">) {
  try {
    const { eventId } = await ctx.params;
    if (!UUID_RE.test(eventId)) throw new HttpError(404, "Event not found");
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "Invalid input");
    const { playerId } = parsed.data;
    const deviceHash = hashToken(parsed.data.deviceToken);

    const db = getAdminDb();
    const { data: player, error: pErr } = await db
      .from("players")
      .select("id, name")
      .eq("id", playerId)
      .eq("event_id", eventId)
      .maybeSingle();
    assertDb(pErr);
    if (!player) throw new HttpError(404, "Player not found");

    const { data: claims, error: cErr } = await db
      .from("player_claims")
      .select("player_id, device_hash")
      .eq("event_id", eventId);
    assertDb(cErr);
    const mine = claims?.find((c) => c.device_hash === deviceHash);
    const existing = claims?.find((c) => c.player_id === playerId);

    if (existing && existing.device_hash === deviceHash) return jsonOk({ playerId });
    if (mine) {
      return Response.json(
        { error: "This device has already picked a character", playerId: mine.player_id },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (existing) throw new HttpError(409, `${player.name} is already taken`);

    const { error: iErr } = await db.from("player_claims").insert({ player_id: playerId, event_id: eventId, device_hash: deviceHash });
    if (iErr?.code === "23505") throw new HttpError(409, `${player.name} is already taken`);
    assertDb(iErr);
    const { error: uErr } = await db.from("players").update({ claimed_at: new Date().toISOString() }).eq("id", playerId).eq("event_id", eventId);
    assertDb(uErr);
    await db.from("audit_log").insert({ event_id: eventId, action: "claimPlayer", entity: "player", entity_id: playerId, after: { name: player.name } });
    return jsonOk({ playerId });
  } catch (err) {
    return toErrorResponse(err);
  }
}
