import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/format";
import { respondRepresentation } from "./actions";
import Flash from "@/components/Flash";
export const metadata = { title: "Agencies and submissions", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const p = await requireUser("/candidate/agencies");
  const [{ data: reps }, { data: subs }] = await Promise.all([db().from("representations").select("id,status,requested_at,agency:kv_organisations(name,slug,verification_status)").eq("candidate_id", p.id).order("requested_at", { ascending: false }), db().from("submissions").select("id,status,submitted_at,agency:kv_organisations(name),client:kv_agency_clients(name),mandate:kv_mandates(title)").eq("candidate_id", p.id).order("submitted_at", { ascending: false })]);
  const B = ({ id, act, t }: { id: string; act: string; t: string }) => <form action={respondRepresentation}><input type="hidden" name="id" value={id} /><input type="hidden" name="act" value={act} /><button className={`btn btn-sm ${act === "accept" ? "btn-ok" : "btn-line"}`}>{t}</button></form>;
  return (<div className="wrap max-w-3xl py-8"><h1 className="text-3xl">Agencies and submissions</h1><p className="mt-1 text-sm text-muted">An agency can represent you only if you accept. You can withdraw at any time. You can see every submission made for you.</p><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    <h2 className="mt-4 text-2xl">Representation requests</h2><ul className="mt-2 space-y-2">{(reps || []).map((r: any) => <li key={r.id} className="card flex flex-wrap items-center justify-between gap-2 p-4 text-sm"><span><b>{r.agency?.name}</b> {r.agency?.verification_status === "verified" ? <span className="chip chip-ok">verified agency</span> : <span className="chip chip-warn">not verified</span>} · {r.status} · {dateFmt(r.requested_at)}</span><span className="flex gap-2">{r.status === "pending" && <><B id={r.id} act="accept" t="Accept" /><B id={r.id} act="decline" t="Decline" /></>}{r.status === "accepted" && <B id={r.id} act="revoke" t="Withdraw consent" />}</span></li>)}{!reps?.length && <li className="text-sm text-muted">No requests.</li>}</ul>
    <h2 className="mt-6 text-2xl">Submitted on your behalf</h2><ul className="mt-2 space-y-2">{(subs || []).map((s: any) => <li key={s.id} className="card p-4 text-sm"><b>{s.agency?.name}</b> submitted you to <b>{s.client?.name}</b> for {s.mandate?.title} · <span className="chip">{s.status}</span> · {dateFmt(s.submitted_at)}</li>)}{!subs?.length && <li className="text-sm text-muted">Nothing submitted yet.</li>}</ul></div>);
}
