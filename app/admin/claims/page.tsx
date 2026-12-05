import { db } from "@/lib/db";
import Btn from "@/components/Btn";
import { dateFmt } from "@/lib/format";
import Flash from "@/components/Flash";
import { decideClaim } from "../actions";
export const metadata = { title: "Company claims", robots: { index: false } };
export const dynamic = "force-dynamic";
const dom = (s: string) => (s || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const { data } = await db().from("org_claims").select("*, org:kv_organisations(name,slug,website,country,claimed)").eq("status", "pending").order("created_at"); const uids = [...new Set((data || []).map((c: any) => c.user_id))]; const { data: profs } = uids.length ? await db().from("profiles").select("id,full_name,email").in("id", uids) : { data: [] as any[] }; const pm = new Map((profs || []).map((x: any) => [x.id, x])); (data || []).forEach((c: any) => { c.who = pm.get(c.user_id); });
  const free = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "proton.me", "rediffmail.com"];
  return (<div><h1 className="text-3xl">Company claims ({data?.length || 0})</h1><p className="text-sm text-muted">Someone says they work at an imported company. Check the email domain against the company website before approving. Approving hands over the page but does not verify the organisation.</p><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    <ul className="mt-3 space-y-3">{(data || []).map((c: any) => { const ed = c.work_email.split("@")[1] || ""; const wd = dom(c.org?.website || ""); const match = !!wd && (ed === wd || ed.endsWith("." + wd) || wd.endsWith("." + ed)); const isFree = free.includes(ed);
      return (<li key={c.id} className="card p-4 text-sm"><p className="text-lg font-bold">{c.org?.name} <span className="chip">{c.org?.country}</span></p><p>{c.who?.full_name} · {c.role_title} · {c.work_email} · {dateFmt(c.created_at)}</p><p className={match ? "font-bold text-ok" : isFree ? "font-bold text-bad" : "font-bold text-warn"}>{match ? "Email domain matches the company website." : isFree ? "Free email address: weak proof." : `Email domain (${ed}) does not obviously match the website (${wd || "none listed"}).`}</p>{c.note && <p className="mt-1 text-muted">{c.note}</p>}
        <form action={decideClaim} className="mt-2 flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={c.id} /><div className="grow"><label className="label">Note (required to reject)</label><input name="note" maxLength={300} className="input" /></div><Btn name="act" value="approve" className="btn btn-ok btn-sm">Approve</Btn><Btn name="act" value="reject" className="btn btn-line btn-sm">Reject</Btn></form></li>); })}{!data?.length && <li className="text-muted">No claims waiting.</li>}</ul></div>);
}
