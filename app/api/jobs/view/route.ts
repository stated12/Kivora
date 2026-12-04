import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { visitorHash, looksLikeBot } from "@/lib/ads";
import { clientIp, allow } from "@/lib/ratelimit";
import { getProfile } from "@/lib/session";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const b: any = await req.json().catch(() => ({})); const j = String(b.j || ""); if (!/^[0-9a-f-]{36}$/.test(j)) return NextResponse.json({ ok: false }, { status: 400 });
  const ua = req.headers.get("user-agent") || ""; if (looksLikeBot(ua) || !(await allow("job_view", 120, 60))) return NextResponse.json({ ok: true, counted: false });
  const p = await getProfile().catch(() => null); if (p) { if (p.isAdmin) return NextResponse.json({ ok: true, counted: false }); const { data: job } = await db().from("jobs").select("org_id").eq("id", j).maybeSingle(); if (job) { const { data: m } = await db().from("org_members").select("user_id").eq("org_id", job.org_id).eq("user_id", p.id).maybeSingle(); if (m) return NextResponse.json({ ok: true, counted: false }); } }
  const { data } = await db().rpc("job_view_record", { p_job: j, p_visitor: visitorHash(await clientIp(), ua) }); return NextResponse.json({ ok: true, counted: !!data });
}
