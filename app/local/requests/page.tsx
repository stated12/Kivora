import Link from "next/link";
import Btn from "@/components/Btn";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { REQ_STATUS } from "@/lib/local";
import { dayFmt, dateFmt } from "@/lib/format";
import { decideRequest, leaveReview } from "../actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "My service requests", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const me = await requireUser("/local/requests"); const { data } = await db().from("ls_requests").select("*, prov:kv_ls_providers(slug,display_name,phone,city)").eq("seeker_id", me.id).order("created_at", { ascending: false }).limit(100); const ids = (data || []).map((r: any) => r.id); const { data: rv } = ids.length ? await db().from("ls_reviews").select("request_id,rating").in("request_id", ids) : { data: [] as any[] }; const reviewed = new Set((rv || []).map((x: any) => x.request_id));
  return (<div className="wrap max-w-3xl py-8"><h1 className="text-3xl">Your service requests</h1><p className="mt-1 text-sm font-bold text-ok">Free. Kivora takes no fee or commission.</p><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    <ul className="mt-3 space-y-3">{(data || []).map((r: any) => (<li key={r.id} className="card p-4 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><Link href={`/local/p/${r.prov?.slug}`} className="font-display text-lg font-bold underline">{r.prov?.display_name}</Link><span className={`chip ${r.status === "accepted" ? "chip-ok" : r.status === "pending" ? "chip-warn" : ""}`}>{REQ_STATUS[r.status]}</span></div><p className="mt-1 whitespace-pre-line">{r.message}</p><p className="mt-1 text-xs text-muted">{dateFmt(r.created_at, "Asia/Kolkata")}{r.preferred_date ? ` · wanted ${dayFmt(r.preferred_date)}` : ""}</p>
      {r.status === "declined" && r.decline_reason && <p className="mt-1 text-muted">Reason: {r.decline_reason}</p>}
      {["pending", "accepted", "completed"].includes(r.status) && <p className="mt-2"><Link href={`/local/chat/${r.id}`} className="btn btn-line btn-sm">Open chat</Link></p>}
      {["accepted", "completed"].includes(r.status) && <p className="mt-2 font-bold">Phone: <a href={`tel:${r.prov?.phone}`} className="underline">{r.prov?.phone}</a> <span className="font-normal text-muted">Agree price and time directly.</span></p>}
      {r.status === "accepted" && <form action={decideRequest} className="mt-2 flex gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="from" value="seeker" /><Btn name="to" value="completed" className="btn btn-ok btn-sm">Job is done</Btn><Btn name="to" value="cancelled" className="btn btn-line btn-sm">Cancel</Btn></form>}
      {r.status === "pending" && <form action={decideRequest} className="mt-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="from" value="seeker" /><Btn name="to" value="cancelled" className="btn btn-line btn-sm">Cancel request</Btn></form>}
      {r.status === "completed" && !reviewed.has(r.id) && <form action={leaveReview} className="mt-3 space-y-2 rounded-xl bg-soft p-3"><input type="hidden" name="id" value={r.id} /><p className="font-bold">How was it?</p><select name="rating" required defaultValue="" className="input"><option value="" disabled>Choose stars</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} {n}</option>)}</select><textarea name="comment" maxLength={500} rows={2} className="input" placeholder="What went well or not? (optional)" /><Submit className="btn btn-primary btn-sm">Post review</Submit></form>}
      {r.status === "completed" && reviewed.has(r.id) && <p className="mt-2 text-xs font-bold text-ok">You reviewed this job.</p>}</li>))}{!data?.length && <li className="card p-6 text-muted">No requests yet. <Link href="/local" className="font-bold underline">Find a professional</Link></li>}</ul></div>);
}
