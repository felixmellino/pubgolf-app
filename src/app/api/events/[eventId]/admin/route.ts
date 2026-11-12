import { executeAdminAction, parseAdminAction } from "@/lib/server/admin-actions";
import { authorizeAdmin } from "@/lib/server/auth";
import { jsonOk, readJson, toErrorResponse } from "@/lib/server/http";
import { getAdminDb } from "@/lib/server/supabase-admin";

/**
 * The single write endpoint for admins. Every request is authorized against
 * the event's admin token hash BEFORE the body is parsed or anything is written.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/events/[eventId]/admin">) {
  try {
    const { eventId } = await ctx.params;
    const db = getAdminDb();
    await authorizeAdmin(req, eventId, db);
    const action = parseAdminAction(await readJson(req));
    const data = await executeAdminAction(db, eventId, action);
    return jsonOk(data);
  } catch (err) {
    return toErrorResponse(err);
  }
}
