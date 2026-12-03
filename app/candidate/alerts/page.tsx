import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { searchJobs } from "@/lib/jobs";
import { cleanParams, describe } from "@/lib/alerts";
import { openSearch, deleteSearch } from "./actions";
import Flash from "@/components/Flash";
export const metadata = { title: "Job alerts", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const p = await requireUser("/candidate/alerts");
  const { data: ss } = await db().from("saved_searches").select("*").eq("user_id", p.id).order("created_at", { ascending: false });
  const rows = await Promise.all((ss || []).map(async (s: any) => { const q = cleanParams(s.params); const { jobs, more } = await searchJobs({ q: q.q, city: q.city, cat: q.cat, country: q.country, mode: q.mode, type: q.type, alsoRemote: !!q.remote, since: s.last_seen_at }); return { s, q, n: jobs.length, more }; }));
  const { data: inv } = await db().from("invites").select("id,message,created_at,job:kv_jobs(title,slug,city),org:kv_organisations(name)").eq("candidate_id", p.id).order("created_at", { ascending: false }).limit(20);
  return (<div className="wrap max-w-3xl py-8"><h1 className="text-3xl">Job alerts and invitations</h1><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    {inv?.length ? <><h2 className="mt-4 text-2xl">Invitations to apply</h2><ul className="mt-2 space-y-2">{inv.map((i: any) => <li key={i.id} className="card p-4 text-sm"><b>{i.org?.name}</b> invited you to apply for <Link className="underline" href={`/jobs/${i.job?.slug}`}>{i.job?.title}</Link>{i.job?.city ? ` in ${i.job.city}` : ""}.{i.message && <p className="mt-1 text-muted">&ldquo;{i.message}&rdquo;</p>}</li>)}</ul></> : null}
    <h2 className="mt-6 text-2xl">Your alerts</h2><p className="text-sm text-muted">Alerts show jobs published since you last opened them. Save one from the job search page. Alerts are shown here and in your notifications, not emailed yet.</p>
    {rows.length ? <ul className="mt-3 space-y-3">{rows.map(({ s, q, n, more }) => <li key={s.id} className="card flex flex-wrap items-center justify-between gap-3 p-4"><div><b>{s.name}</b><p className="text-xs text-muted">{describe(q)}</p></div><div className="flex items-center gap-2"><span className={`chip ${n ? "chip-ok" : ""}`}>{n ? `${n}${more ? "+" : ""} new` : "No new jobs"}</span><form action={openSearch}><input type="hidden" name="id" value={s.id} /><button className="btn btn-primary btn-sm">Open</button></form><form action={deleteSearch}><input type="hidden" name="id" value={s.id} /><button className="btn btn-line btn-sm">Delete</button></form></div></li>)}</ul> : <div className="card mt-3 p-6 text-center text-sm"><p>No alerts yet.</p><Link href="/jobs" className="btn btn-primary mt-3">Search jobs</Link></div>}</div>);
}
