import Link from "next/link";
import { requireOrg } from "@/lib/session";
import { db } from "@/lib/db";
import { entitlement, getSetting } from "@/lib/jobs";
import Flash from "@/components/Flash";
import { dateFmt, rupees } from "@/lib/format";
export const metadata = { title: "Hiring dashboard" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; welcome?: string }> }) {
  const sp = await searchParams; const { org } = await requireOrg("/org");
  const [{ data: jobs }, starter, { data: ent }, { data: ledger }, plans] = await Promise.all([
    db().from("jobs").select("id,title,status,published_at,expires_at,consumption_source,created_at").eq("org_id", org.id).order("created_at", { ascending: false }).limit(100),
    getSetting<any>("starter", {}), db().from("entitlements").select("quantity,used,expires_at").eq("org_id", org.id),
    db().from("usage_ledger").select("*").eq("org_id", org.id).order("created_at", { ascending: false }).limit(10), getSetting<any[]>("plans", [])]);
  const ids = (jobs || []).map((j: any) => j.id); const { data: apps } = ids.length ? await db().from("applications").select("job_id,status").in("job_id", ids) : { data: [] };
  const count = (jid: string) => (apps || []).filter((a: any) => a.job_id === jid).length;
  const usedStarter = (jobs || []).filter((j: any) => j.consumption_source === "starter" && j.status === "published").length;
  const purchasedLeft = (ent || []).filter((e: any) => !e.expires_at || new Date(e.expires_at) > new Date()).reduce((a: number, e: any) => a + (e.quantity - e.used), 0);
  const e = entitlement(org, usedStarter, starter?.[`${org.kind}_active_limit`] ?? 0, purchasedLeft);
  const pass = org.kind === "agency" ? "Founding Recruiter Access Pass" : "Introductory offer";
  const verified = org.verification_status === "verified";
  return (<div className="wrap py-8"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="kicker">{org.kind === "agency" ? "Recruitment agency" : "Direct employer"}</p><h1 className="text-3xl">{org.name}</h1></div><Link href="/org/jobs/new" className="btn btn-primary">+ Post a job</Link></div>
    <div className="mt-3 space-y-2">{sp.welcome && <p className="notice notice-ok">Your organisation is created. Next: verify it, then post your first job.</p>}<Flash err={sp.e} ok={sp.ok} /></div>
    {!verified && <div className="notice notice-info mt-3">{org.verification_status === "pending" ? "Verification is under review. You can save drafts now, and publish once verified." : org.verification_status === "rejected" ? `Verification was not approved${org.verification_note ? `: ${org.verification_note}` : ""}. Update your details and submit again.` : "Verify your organisation to publish jobs."} <Link href="/org/settings" className="underline">Open settings</Link></div>}
    <div className="mt-4 grid gap-4 md:grid-cols-3">
      <div className="card p-4 md:col-span-2"><p className="label">{pass}</p>
        {e.trialActive ? (<><p className="text-3xl font-extrabold">{e.trialPostsLeft} of {e.trialTotal} posts left</p><p className="text-sm font-bold">{e.daysLeft} day{e.daysLeft === 1 ? "" : "s"} left · ends {dateFmt(e.endsAt)}</p><p className="mt-2 text-xs text-muted">All standard features are included. No card was taken and nothing renews automatically. The posts are shared by everyone in your organisation. Drafts and edits do not use a post. Time is measured on our servers, from your registration.</p></>)
          : e.trialEnded ? (<><p className="text-xl font-extrabold">Your pass ended {dateFmt(e.endsAt)}</p><p className="mt-1 text-sm">Jobs that are already live stay live until their own end date. All your data is kept. New posts need a Starter allowance or a paid plan.</p></>)
          : <p className="font-bold">No introductory pass on this organisation.</p>}
        <p className="mt-3 text-sm"><b>Other allowances:</b> Starter {e.starterLeft} free active job{e.starterLeft === 1 ? "" : "s"} available · Purchased posts {e.purchasedLeft} · {e.canPublish ? <span className="font-bold text-ok">you can publish now</span> : <span className="font-bold text-bad">publishing is blocked until you have an allowance</span>}</p></div>
      <div className="card p-4"><p className="label">Verification</p><p className="text-xl font-extrabold">{verified ? "Verified" : org.verification_status}</p><p className="mt-1 text-xs text-muted">Payment never buys verification or better ranking.</p><Link href="/org/settings" className="mt-2 inline-block text-sm font-bold underline">Settings and team</Link></div></div>
    <h2 className="mt-8 text-2xl">Your jobs</h2>
    <p className="mt-3 flex flex-wrap gap-4 text-sm"><Link href="/org/billing" className="underline">Billing: buy more posts and see invoices</Link><Link href="/org/candidates" className="underline">Find candidates</Link>{org.kind === "agency" && <Link href="/org/agency" className="underline">Agency desk</Link>}</p>
    {(jobs || []).length ? <div className="card mt-3 overflow-x-auto"><table className="w-full min-w-[34rem] text-left text-sm"><thead className="bg-soft text-xs uppercase tracking-wide"><tr><th className="p-3">Job</th><th className="p-3">Status</th><th className="p-3">Applicants</th><th className="p-3">Live until</th></tr></thead><tbody>{jobs!.map((j: any) => <tr key={j.id} className="border-t border-line"><td className="p-3"><Link href={`/org/jobs/${j.id}`} className="font-bold underline">{j.title}</Link></td><td className="p-3"><span className={`chip ${j.status === "published" ? "chip-ok" : ""}`}>{j.status}</span></td><td className="p-3">{count(j.id)}</td><td className="p-3">{j.status === "published" ? dateFmt(j.expires_at) : "-"}</td></tr>)}</tbody></table></div> : <div className="card mt-3 p-8 text-center"><p className="font-bold">No jobs yet.</p><Link href="/org/jobs/new" className="btn btn-primary mt-3">Post your first job</Link></div>}
    <h2 className="mt-8 text-2xl">Post usage</h2>{(ledger || []).length ? <ul className="card mt-3 divide-y divide-line text-sm">{ledger!.map((l: any) => <li key={l.id} className="flex justify-between p-3"><span>{l.reason} · source: {l.source}</span><span className="text-muted">{dateFmt(l.created_at)}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted">No posts used yet.</p>}
    <p className="mt-6 text-xs text-muted">After the pass: Starter {rupees(0)} · Single Job {rupees((plans.find((p: any) => p.id === "single") || {}).price_paise)} · see <Link className="underline" href="/pricing">Pricing</Link>. Prices are indicative and set by the platform.</p></div>);
}
