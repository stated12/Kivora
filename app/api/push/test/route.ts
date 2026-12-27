import { NextResponse } from "next/server";
import { getProfile } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { pushConfigured, sendPush } from "@/lib/push";
export const dynamic = "force-dynamic";
/** Sends a test alert to the signed-in user's own devices. */
export async function POST() {
  const p = await getProfile(); if (!p) return NextResponse.json({ error: "Sign in first." }, { status: 401 }); if (!pushConfigured()) return NextResponse.json({ error: "Not set up." }, { status: 503 });
  if (!(await allow("pushtest", 5, 3600, p.id))) return NextResponse.json({ error: "Too many tests. Try again in an hour." }, { status: 429 });
  const n = await sendPush(p.id, { title: "Kivora test alert", body: "Phone notifications are working on this device.", href: "/notifications" });
  return NextResponse.json({ ok: n > 0, sent: n });
}
