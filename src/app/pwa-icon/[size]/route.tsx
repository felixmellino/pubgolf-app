import { ImageResponse } from "next/og";
import { IconArt } from "@/lib/pwa/icon-art";

const SIZES = new Set([192, 512]);

/** PNG icons referenced by the web manifest (any + maskable share the same safe-zone artwork). */
export async function GET(_req: Request, ctx: RouteContext<"/pwa-icon/[size]">) {
  const size = Number((await ctx.params).size);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  return new ImageResponse(<IconArt size={size} />, {
    width: size,
    height: size,
    headers: { "Cache-Control": "public, max-age=604800, immutable" },
  });
}
