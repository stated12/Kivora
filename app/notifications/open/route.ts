import { NextRequest, NextResponse } from "next/server";
import { getProfile } from "@/lib/session";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
/** Opens a notification: marks it read, then goes to its page. Only the owner can open it, and only same-site paths are followed. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || ""; const home = new URL("/notifications", req.url);
  const p = await getProfile().catch(() => null); if (!p) return NextResponse.redirect(new URL("/login?next=" + encodeURIComponent("/notifications"), req.url));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(home);
  const { data } = await db().from("notifications").select("id,href").eq("id", id).eq("user_id", p.id).maybeSingle(); if (!data) return NextResponse.redirect(home);
  await db().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("user_id", p.id).is("read_at", null);
  const h = String(data.href || ""); const ok = h.startsWith("/") && !h.startsWith("//") && !h.includes("\\");
  return NextResponse.redirect(new URL(ok ? h : "/notifications", req.url));
}
