import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { visitorHash, looksLikeBot } from "@/lib/ads";
import { clientIp, allow } from "@/lib/ratelimit";
import { getProfile } from "@/lib/session";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const b: any = await req.json().catch(() => ({})); const id = String(b.id || ""); if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ ok: false }, { status: 400 });
  const ua = req.headers.get("user-agent") || ""; if (looksLikeBot(ua) || !(await allow("press_view", 120, 60))) return NextResponse.json({ ok: true, counted: false });
  const p = await getProfile().catch(() => null); if (p) { if (p.isAdmin) return NextResponse.json({ ok: true, counted: false }); const { data: r } = await db().from("press_releases").select("user_id").eq("id", id).maybeSingle(); if (r?.user_id === p.id) return NextResponse.json({ ok: true, counted: false }); }
  const { data } = await db().rpc("press_record", { p_id: id, p_kind: "view", p_visitor: visitorHash(await clientIp(), ua) }); return NextResponse.json({ ok: true, counted: !!data });
}
