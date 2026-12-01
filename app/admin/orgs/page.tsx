import { db } from "@/lib/db";
import { verifyOrg, adjustTrial } from "../actions";
import Flash from "@/components/Flash";
import { signedUrl } from "@/lib/upload";
import { dateFmt } from "@/lib/format";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; s?: string }> }) {
  const sp = await searchParams; let q = db().from("organisations").select("*").order("created_at", { ascending: false }).limit(200); if (sp.s) q = q.eq("verification_status", sp.s);
  const { data } = await q; const order: Record<string, number> = { pending: 0, unverified: 1, rejected: 2, verified: 3 }; const orgs = (data || []).sort((a: any, b: any) => order[a.verification_status] - order[b.verification_status]);
  const docs: Record<string, string | null> = {}; await Promise.all(orgs.map(async (o: any) => { docs[o.id] = o.verification_doc ? await signedUrl(o.verification_doc).catch(() => null) : null; }));
  const { data: fr } = await db().from("fraud_signals").select("org_id,kind").limit(500);
  return (<div><h1 className="text-3xl">Organisations</h1><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    <div className="mt-3 flex flex-wrap gap-2 text-sm">{[["", "All"], ["pending", "Waiting"], ["unverified", "Unverified"], ["verified", "Verified"], ["rejected", "Rejected"]].map(([v, l]) => <a key={v} href={v ? `/admin/orgs?s=${v}` : "/admin/orgs"} className={`chip ${(sp.s || "") === v ? "bg-navy text-white" : ""}`}>{l}</a>)}</div>
    <ul className="mt-4 space-y-3">{orgs.map((o: any) => (<li key={o.id} className="card p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-lg font-extrabold">{o.name} <span className="chip ml-1">{o.kind}</span> <span className={`chip ml-1 ${o.verification_status === "verified" ? "chip-ok" : "chip-warn"}`}>{o.verification_status}</span></p><p className="text-sm text-muted">{o.city}, {o.state} · registered {dateFmt(o.created_at)} · reg. no. {o.registration_no || "not given"}</p>
      {(fr || []).some((f: any) => f.org_id === o.id) && <p className="mt-1 text-sm font-bold text-bad">Flag: this registration number was already used for a free pass. No trial was granted.</p>}
      <p className="text-sm">Pass: {o.trial_posts_total ? `${o.trial_posts_used}/${o.trial_posts_total} posts used, ends ${dateFmt(o.trial_ends_at)}` : "none"}</p>{docs[o.id] && <a className="text-sm font-bold underline" href={docs[o.id]!} target="_blank" rel="noopener noreferrer">Open document (10-minute link)</a>}</div></div>
      <form action={verifyOrg} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={o.id} /><div className="grow"><label className="label">Note (required to reject)</label><input name="note" maxLength={300} className="input" /></div>{o.verification_status !== "verified" && <button name="act" value="verify" className="btn btn-ok btn-sm">Verify</button>}<button name="act" value="reject" className="btn btn-line btn-sm">Reject</button></form>
      <details className="mt-2"><summary className="cursor-pointer text-sm font-bold">Adjust trial (reason required, audited)</summary><form action={adjustTrial} className="mt-2 flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={o.id} /><div><label className="label">Add posts</label><input name="posts" type="number" className="input !w-24" defaultValue="0" /></div><div><label className="label">Add days</label><input name="days" type="number" className="input !w-24" defaultValue="0" /></div><div className="grow"><label className="label">Reason *</label><input name="reason" required className="input" /></div><button className="btn btn-dark btn-sm">Apply</button></form></details></li>))}
      {!orgs.length && <li className="text-muted">No organisations yet.</li>}</ul></div>);
}
