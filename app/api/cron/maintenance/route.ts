import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { notifyOrg } from "@/lib/notify";
export const dynamic = "force-dynamic";
/** Daily server-side job (Vercel Cron). Does not depend on any browser. Protected by CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const out: Record<string, number> = {};
  // 1. Expire vacancies that reached their end date or application deadline. Applications and history are kept.
  const now = new Date().toISOString(); const today = now.slice(0, 10);
  const e1 = await db().from("jobs").update({ status: "expired", updated_at: now }).eq("status", "published").lt("expires_at", now).select("id");
  const e2 = await db().from("jobs").update({ status: "expired", updated_at: now }).eq("status", "published").lt("deadline", today).select("id");
  out.expired = (e1.data?.length || 0) + (e2.data?.length || 0);
  // 2. Respectful pass reminders: once at 3 days left and once when the pass has ended. Each is sent at most once per organisation.
  const soon = new Date(Date.now() + 3 * 864e5).toISOString();
  const { data: orgs } = await db().from("organisations").select("id,name,trial_ends_at,trial_posts_total,trial_posts_used").gt("trial_posts_total", 0).not("trial_ends_at", "is", null).limit(1000);
  let sent = 0;
  for (const o of orgs || []) {
    const ends = new Date(o.trial_ends_at).toISOString(); const kind = ends < now ? "ended" : ends <= soon ? "soon" : null; if (!kind) continue;
    const key = `trial_reminder:${kind}`; const { data: ex } = await db().from("audit_logs").select("id").eq("action", key).eq("target", o.id).maybeSingle(); if (ex) continue;
    await db().from("audit_logs").insert({ actor_id: null, action: key, target: o.id });
    await notifyOrg(o.id, kind === "soon" ? { title: "Your free recruiter pass ends soon", body: `${o.trial_posts_total - o.trial_posts_used} free post(s) left. Unused posts expire with the pass. Nothing renews automatically.`, href: "/org" } : { title: "Your free recruiter pass has ended", body: "Your live jobs and data are kept. Choose what to do next. Nothing was charged.", href: "/pricing" }); sent++;
  }
  out.reminders = sent;
  return NextResponse.json({ ok: true, ...out });
}
