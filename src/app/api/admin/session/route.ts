import { z } from "zod";
import { eventIdForToken } from "@/lib/server/auth";
import { HttpError, assertDb, jsonOk, readJson, toErrorResponse } from "@/lib/server/http";
import { getAdminDb } from "@/lib/server/supabase-admin";

const schema = z.object({ token: z.string().min(1).max(200) });

/** Resolves an admin link token to its event so the admin can sign in on a new device. */
export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "Token fehlt");
    const db = getAdminDb();
    const eventId = await eventIdForToken(parsed.data.token, db);
    if (!eventId) throw new HttpError(403, "Ungültiger Admin-Link");
    const { data, error } = await db.from("events").select("id, join_code, name").eq("id", eventId).single();
    assertDb(error);
    if (!data) throw new HttpError(404, "Event nicht gefunden");
    return jsonOk({ eventId: data.id, joinCode: data.join_code, name: data.name });
  } catch (err) {
    return toErrorResponse(err);
  }
}
