import { z } from "zod";
import { DEFAULT_PENALTIES } from "@/lib/defaults";
import { ROSTER } from "@/lib/roster";
import { serverEnv } from "@/lib/server/env";
import { HttpError, assertDb, jsonOk, readJson, toErrorResponse } from "@/lib/server/http";
import { getAdminDb } from "@/lib/server/supabase-admin";
import { generateAdminToken, generateJoinCode, hashToken } from "@/lib/server/tokens";

const createEventSchema = z.object({
  name: z.string().trim().min(1, "Name fehlt").max(80),
  event_date: z.iso.date(),
  creationCode: z.string().max(200).optional(),
});

/** Creates a team-mode event with the roster and penalty catalog; returns its admin token exactly once (only the hash is stored). */
export async function POST(req: Request) {
  try {
    const parsed = createEventSchema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Ungültige Eingabe");
    const input = parsed.data;

    const requiredCode = serverEnv.eventCreationCode;
    if (requiredCode && input.creationCode !== requiredCode) {
      throw new HttpError(403, "Falscher Erstellungs-Code");
    }

    const db = getAdminDb();
    let event: { id: string; join_code: string } | null = null;
    for (let attempt = 0; attempt < 5 && !event; attempt++) {
      const { data, error } = await db
        .from("events")
        .insert({
          name: input.name,
          event_date: input.event_date,
          mode: "teams",
          allow_self_join: false,
          join_code: generateJoinCode(),
        })
        .select("id, join_code")
        .single();
      if (error?.code === "23505") continue; // join code collision, retry
      assertDb(error);
      event = data;
    }
    if (!event) throw new Error("Could not allocate a unique join code");

    const token = generateAdminToken();
    const { error: secretError } = await db
      .from("event_secrets")
      .insert({ event_id: event.id, admin_token_hash: hashToken(token) });
    if (secretError) {
      await db.from("events").delete().eq("id", event.id);
      assertDb(secretError);
    }

    const { error: seedError } = await db.from("penalty_types").insert(
      DEFAULT_PENALTIES.map((p, i) => ({ ...p, event_id: event.id, sort_order: i })),
    );
    assertDb(seedError);
    // Preconfigured characters; everyone picks theirs on their own device.
    const { error: rosterError } = await db.from("players").insert(ROSTER.map((r) => ({ event_id: event.id, name: r.name })));
    assertDb(rosterError);
    await db.from("audit_log").insert({ event_id: event.id, action: "createEvent", entity: "event", entity_id: event.id, after: { name: input.name } });

    return jsonOk({ eventId: event.id, joinCode: event.join_code, token });
  } catch (err) {
    return toErrorResponse(err);
  }
}
