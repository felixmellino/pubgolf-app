import { UUID_RE, assertDb } from "@/lib/server/http";
import { getAdminDb } from "@/lib/server/supabase-admin";

/** Serves a character photo. URLs carry ?v=<photo_version>, so responses can be cached forever. */
export async function GET(_req: Request, ctx: RouteContext<"/api/players/[playerId]/photo">) {
  const { playerId } = await ctx.params;
  if (!UUID_RE.test(playerId)) return new Response("Not found", { status: 404 });
  try {
    const { data, error } = await getAdminDb().from("player_photos").select("mime, data").eq("player_id", playerId).maybeSingle();
    assertDb(error);
    if (!data) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    return new Response(Buffer.from(data.data as string, "base64"), {
      headers: {
        "Content-Type": data.mime as string,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error(err);
    return new Response("Error", { status: 500 });
  }
}
