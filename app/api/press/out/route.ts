import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { visitorHash, looksLikeBot, safeUrl } from "@/lib/ads";
import { clientIp, allow } from "@/lib/ratelimit";
import { getProfile } from "@/lib/session";
export const dynamic = "force-dynamic";
/** Click redirect to the organisation's website. The destination comes from our database, never from the link, so it cannot be an open redirect. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || ""; if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.redirect(new URL("/press", req.url), 302);
  const { data: r } = await db().from("press_releases").select("website,user_id,status").eq("id", id).maybeSingle(); const dest = r && r.status === "approved" && r.website ? safeUrl(r.website) : null; if (!dest) return NextResponse.redirect(new URL("/press", req.url), 302);
  const ua = req.headers.get("user-agent") || ""; let count = !looksLikeBot(ua) && (await allow("press_clk", 30, 60)); if (count) { const p = await getProfile().catch(() => null); if (p && (p.isAdmin || p.id === r!.user_id)) count = false; }
  if (count) await db().rpc("press_record", { p_id: id, p_kind: "click", p_visitor: visitorHash(await clientIp(), ua) }); return NextResponse.redirect(dest, 302);
}
