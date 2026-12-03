import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { adTokenOk, visitorHash, looksLikeBot, safeUrl } from "@/lib/ads";
import { clientIp, allow } from "@/lib/ratelimit";
import { getProfile } from "@/lib/session";
export const dynamic = "force-dynamic";
/** Click redirect. The destination comes from our database, never from the link, so it cannot be used as an open redirect. */
export async function GET(req: Request) {
  const u = new URL(req.url); const c = u.searchParams.get("c") || "", t = u.searchParams.get("t") || "";
  if (!/^[0-9a-f-]{36}$/.test(c) || !adTokenOk(c, t)) return NextResponse.redirect(new URL("/", req.url), 302);
  const { data: camp } = await db().from("campaigns").select("dest_url,advertiser_id").eq("id", c).maybeSingle();
  const { data: ok } = await db().rpc("ad_eligible", { p_campaign: c }); const dest = camp && ok ? safeUrl(camp.dest_url) : null; if (!dest) return NextResponse.redirect(new URL("/", req.url), 302);
  const ua = req.headers.get("user-agent") || ""; let count = !looksLikeBot(ua) && (await allow("ad_clk", 30, 60));
  if (count) { const p = await getProfile().catch(() => null); if (p) { if (p.isAdmin) count = false; else { const { data: a } = await db().from("advertisers").select("id").eq("user_id", p.id).maybeSingle(); if (a && a.id === camp!.advertiser_id) count = false; } } }
  if (count) await db().rpc("ad_record", { p_campaign: c, p_kind: "click", p_visitor: visitorHash(await clientIp(), ua), p_bucket: Math.floor(Date.now() / 600000) });
  return NextResponse.redirect(dest, 302);
}
