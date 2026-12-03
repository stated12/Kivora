import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { adTokenOk, visitorHash, looksLikeBot } from "@/lib/ads";
import { clientIp, allow } from "@/lib/ratelimit";
import { getProfile } from "@/lib/session";
export const dynamic = "force-dynamic";
/** Impression beacon. Needs the signed token issued when the ad was served. One impression per visitor per campaign per hour. */
export async function POST(req: Request) {
  const b: any = await req.json().catch(() => ({})); const c = String(b.c || ""), t = String(b.t || "");
  if (!/^[0-9a-f-]{36}$/.test(c) || !adTokenOk(c, t)) return NextResponse.json({ ok: false }, { status: 400 });
  const ua = req.headers.get("user-agent") || ""; if (looksLikeBot(ua)) return NextResponse.json({ ok: true, counted: false });
  if (!(await allow("ad_evt", 90, 60))) return NextResponse.json({ ok: false }, { status: 429 });
  const p = await getProfile().catch(() => null); if (p) { if (p.isAdmin) return NextResponse.json({ ok: true, counted: false }); const { data: a } = await db().from("advertisers").select("id").eq("user_id", p.id); if (a?.length) { const { data: own } = await db().from("campaigns").select("id").eq("id", c).in("advertiser_id", a.map((x: any) => x.id)).maybeSingle(); if (own) return NextResponse.json({ ok: true, counted: false }); } }
  const { data } = await db().rpc("ad_record", { p_campaign: c, p_kind: "impression", p_visitor: visitorHash(await clientIp(), ua), p_bucket: Math.floor(Date.now() / 3600000) });
  return NextResponse.json({ ok: true, counted: !!data });
}
