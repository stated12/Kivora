import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { searchJobs } from "@/lib/jobs";
import { cleanParams, describe, toQuery } from "@/lib/alerts";
import { emailUser, emailConfigured } from "@/lib/email";
export const dynamic = "force-dynamic"; export const maxDuration = 60;
/** Daily job-alert digest: one email per person listing new jobs for their saved searches. Called by Vercel Cron with CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET; if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!emailConfigured()) return NextResponse.json({ ok: true, skipped: "email not configured" });
  const { data: ss } = await db().from("saved_searches").select("id,user_id,name,params,last_emailed_at").order("user_id").limit(400); const by: Record<string, any[]> = {}; (ss || []).forEach((s: any) => (by[s.user_id] ||= []).push(s));
  let sent = 0, users = 0;
  for (const uid of Object.keys(by).slice(0, 120)) {
    users++; const lines: string[] = []; const done: string[] = []; const first = await db().from("profiles").select("email_optout").eq("id", uid).maybeSingle(); if (first.data?.email_optout) continue;
    for (const s of by[uid]) { const q = cleanParams(s.params); const { jobs, more } = await searchJobs({ q: q.q, city: q.city, cat: q.cat, country: q.country, mode: q.mode, type: q.type, alsoRemote: !!q.remote, since: s.last_emailed_at }); done.push(s.id); if (jobs.length) lines.push(`${s.name}: ${jobs.length}${more ? "+" : ""} new (${jobs.slice(0, 3).map((j: any) => j.title).join("; ")})\n${(process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "")}/jobs?${toQuery(q)}`); }
    if (lines.length && (await emailUser(uid, { subject: "New jobs for your Kivora alerts", heading: "New jobs for your alerts", body: lines.join("\n\n"), href: "/candidate/alerts", cta: "See your alerts", kind: "alert_digest" }))) sent++;
    if (done.length) await db().from("saved_searches").update({ last_emailed_at: new Date().toISOString() }).in("id", done);
  }
  return NextResponse.json({ ok: true, users, sent });
}
