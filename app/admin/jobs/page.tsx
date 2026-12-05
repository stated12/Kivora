import { db } from "@/lib/db";
import Btn from "@/components/Btn";
import { adminJob, resolveReport } from "../actions";
import Flash from "@/components/Flash";
import { dateFmt } from "@/lib/format";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams;
  const [{ data: jobs }, { data: reps }] = await Promise.all([db().from("jobs").select("id,title,status,city,created_at,org:kv_organisations(name,verification_status)").in("status", ["submitted", "published", "paused"]).order("created_at", { ascending: false }).limit(100), db().from("job_reports").select("*, job:kv_jobs(title,slug)").eq("status", "open").order("created_at", { ascending: false }).limit(100)]);
  return (<div><h1 className="text-3xl">Jobs and reports</h1><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    <h2 className="mt-4 text-xl">Open reports ({(reps || []).length})</h2>{(reps || []).length ? <ul className="mt-2 space-y-2">{reps!.map((r: any) => <li key={r.id} className="card p-3 text-sm"><b>{r.job?.title}</b> · {r.reason} <span className="text-muted">{dateFmt(r.created_at)}</span>{r.detail && <p>{r.detail}</p>}<form action={resolveReport} className="mt-2"><input type="hidden" name="id" value={r.id} /><button className="btn btn-line btn-sm">Mark resolved</button></form></li>)}</ul> : <p className="text-sm text-muted">No open reports.</p>}
    <h2 className="mt-6 text-xl">Jobs</h2><ul className="mt-2 space-y-2">{(jobs || []).map((j: any) => <li key={j.id} className="card p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span><b>{j.title}</b> · {j.org?.name} ({j.org?.verification_status}) · {j.city} <span className="chip ml-1">{j.status}</span></span>
      <form action={adminJob} className="flex flex-wrap items-center gap-2"><input type="hidden" name="id" value={j.id} /><input name="note" placeholder="Note to employer" className="input !w-44 !py-1" maxLength={300} />{j.status === "submitted" && <Btn name="act" value="approve" className="btn btn-ok btn-sm">Approve</Btn>}<Btn name="act" value="close" className="btn btn-line btn-sm">Close</Btn><Btn name="act" value="reject" className="btn btn-line btn-sm">Reject</Btn></form></div></li>)}{!(jobs || []).length && <li className="text-muted">No jobs yet.</li>}</ul></div>);
}
