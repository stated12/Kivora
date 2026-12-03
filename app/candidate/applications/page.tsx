import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { candidateAction } from "../actions";
import Flash from "@/components/Flash";
import { APP_STATUS, dateFmt } from "@/lib/format";
export const metadata = { title: "My applications" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; applied?: string }> }) {
  const sp = await searchParams; const p = await requireUser("/candidate/applications");
  const { data: apps } = await db().from("applications").select("id,status,created_at,updated_at,job:kv_jobs(title,slug,city,org:kv_organisations(name))").eq("candidate_id", p.id).order("created_at", { ascending: false });
  const ids = (apps || []).map((a: any) => a.id); const { data: ev } = ids.length ? await db().from("application_events").select("application_id,to_status,actor_role,note,created_at").in("application_id", ids).order("created_at") : { data: [] };
  const Btn = ({ id, to, children, cls = "btn-line" }: any) => <form action={candidateAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={to} /><button className={`btn ${cls} btn-sm`}>{children}</button></form>;
  return (<div className="wrap max-w-3xl py-8"><h1 className="text-3xl">My applications</h1><div className="mt-3 space-y-2">{sp.applied && <p className="notice notice-ok">Application sent. The employer has been notified.</p>}<Flash err={sp.e} ok={sp.ok} /></div>
    {(apps || []).length ? <ul className="mt-4 space-y-4">{apps!.map((a: any) => (<li key={a.id} className="card p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><Link href={`/jobs/${a.job?.slug}`} className="text-lg font-extrabold underline">{a.job?.title}</Link><p className="text-sm text-muted">{a.job?.org?.name} · {a.job?.city}</p></div><span className="chip chip-ok">{APP_STATUS[a.status]}</span></div>
      <ol className="mt-3 space-y-1 border-l-2 border-line pl-3 text-xs">{(ev || []).filter((e: any) => e.application_id === a.id).map((e: any, i: number) => <li key={i}><b>{APP_STATUS[e.to_status]}</b> <span className="text-muted">{dateFmt(e.created_at)} · {e.actor_role}</span>{e.note && <span className="block text-muted">Note: {e.note}</span>}</li>)}</ol>
      <div className="mt-3 flex flex-wrap gap-2"><Link href={`/messages/${a.id}`} className="btn btn-dark btn-sm">Messages and interview</Link>{a.status === "offer_made" && <><Btn id={a.id} to="offer_accepted" cls="btn-ok">Accept offer</Btn><Btn id={a.id} to="offer_declined">Decline offer</Btn></>}{a.status === "offer_accepted" && <Btn id={a.id} to="joined" cls="btn-ok">I have joined</Btn>}{!["rejected", "withdrawn", "joined", "no_show", "offer_declined"].includes(a.status) && <Btn id={a.id} to="withdrawn">Withdraw</Btn>}</div></li>))}</ul>
      : <div className="card mt-4 p-8 text-center"><p className="font-bold">You have not applied to any job yet.</p><Link href="/jobs" className="btn btn-primary mt-3">Find jobs</Link></div>}</div>);
}
