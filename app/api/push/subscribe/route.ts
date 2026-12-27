import { NextResponse } from "next/server";
import { getProfile } from "@/lib/session";
import { db } from "@/lib/db";
import { pushConfigured } from "@/lib/push";
export const dynamic = "force-dynamic";
/** Saves or removes this browser's push subscription for the signed-in user. */
export async function POST(req: Request) {
  const p = await getProfile(); if (!p) return NextResponse.json({ error: "Sign in first." }, { status: 401 }); if (!pushConfigured()) return NextResponse.json({ error: "Phone notifications are not switched on yet." }, { status: 503 });
  const b: any = await req.json().catch(() => null); const e = String(b?.endpoint || ""), k1 = String(b?.keys?.p256dh || ""), k2 = String(b?.keys?.auth || "");
  if (!/^https:\/\//.test(e) || e.length > 600 || !k1 || !k2 || k1.length > 200 || k2.length > 100) return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  const { error } = await db().from("push_subs").upsert({ user_id: p.id, endpoint: e, p256dh: k1, auth: k2 }, { onConflict: "endpoint" }); if (error) { console.error("[push] save failed:", error.code, error.message); return NextResponse.json({ error: error.code === "42P01" || /push_subs/.test(error.message) ? "Could not save: the notifications table is missing. Run 19_push.sql in the same Supabase project this site uses." : `Could not save (${error.code || "error"}: ${String(error.message).slice(0, 120)}).` }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: Request) {
  const p = await getProfile(); if (!p) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b: any = await req.json().catch(() => null); const e = String(b?.endpoint || ""); if (e) await db().from("push_subs").delete().eq("user_id", p.id).eq("endpoint", e);
  return NextResponse.json({ ok: true });
}
