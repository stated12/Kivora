import Link from "next/link";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/format";
import { countryName } from "@/lib/world";
export const dynamic = "force-dynamic";
export const metadata = { title: "Employers and agencies (admin)", robots: { index: false } };
const PER = 50;
const clean = (s?: string) => (s || "").replace(/[,()%*\\"']/g, " ").trim().slice(0, 60);
type SP = { kind?: string; src?: string; q?: string; p?: string; s?: string };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; const q = clean(sp.q); const page = Math.max(1, parseInt(sp.p || "1") || 1);
  const kind = sp.kind === "employer" || sp.kind === "agency" ? sp.kind : ""; const src = sp.src === "registered" || sp.src === "synced" ? sp.src : "";
  const cnt = async (f: (q: any) => any) => { const { count } = await f(db().from("organisations").select("id", { count: "exact", head: true })); return count || 0; };
  const [nReg, nAg, nSync] = await Promise.all([cnt((x) => x.eq("kind", "employer").eq("claimed", true)), cnt((x) => x.eq("kind", "agency")), cnt((x) => x.eq("claimed", false))]);
  let query = db().from("organisations").select("id,name,kind,city,state,country,claimed,verification_status,website,created_at,registration_no", { count: "exact" });
  if (kind) query = query.eq("kind", kind); if (src === "registered") query = query.eq("claimed", true); if (src === "synced") query = query.eq("claimed", false);
  if (sp.s) query = query.eq("verification_status", sp.s); if (q) query = query.or(`name.ilike.%${q}%,city.ilike.%${q}%,registration_no.ilike.%${q}%`);
  const { data, count, error } = await query.order("created_at", { ascending: false }).range((page - 1) * PER, page * PER - 1);
  const rows: any[] = data || [];
  const jobs = await Promise.all(rows.map((o) => db().from("jobs").select("id", { count: "exact", head: true }).eq("org_id", o.id).eq("status", "published").then((r: any) => r.count || 0)));
  const total = count || 0, pages = Math.max(1, Math.ceil(total / PER)); const base = { ...(kind ? { kind } : {}), ...(src ? { src } : {}), ...(sp.s ? { s: sp.s } : {}), ...(q ? { q } : {}) };
  const link = (p: number) => `/admin/directory?${new URLSearchParams({ ...base, p: String(p) })}`; const tab = (l: string, n: number, k: string, s: string) => { const on = kind === k && src === s; return <Link key={l} href={`/admin/directory?${new URLSearchParams({ ...(k ? { kind: k } : {}), ...(s ? { src: s } : {}) })}`} className={`chip !px-4 !py-2 text-sm ${on ? "bg-navy text-white" : ""}`}>{l} ({n.toLocaleString("en")})</Link>; };
  return (<div><h1 className="text-3xl">Employers and agencies</h1><p className="mt-1 text-sm text-muted">Registered means someone signed up and owns the account. Synced means the company name came from a job feed such as Adzuna and nobody has claimed it yet.</p>
    {error && <p className="notice notice-bad mt-3">{error.message}</p>}
    <div className="mt-3 flex flex-wrap gap-2">{tab("All", nReg + nAg + nSync, "", "")}{tab("Registered employers", nReg, "employer", "registered")}{tab("Agencies", nAg, "agency", "")}{tab("Synced from job feeds", nSync, "", "synced")}</div>
    <form className="card mt-4 flex flex-wrap items-end gap-3 p-3">{kind && <input type="hidden" name="kind" value={kind} />}{src && <input type="hidden" name="src" value={src} />}<div className="grow"><label className="label">Search name, city or registration number</label><input name="q" defaultValue={q} className="input" /></div><div><label className="label">Verification</label><select name="s" defaultValue={sp.s || ""} className="input"><option value="">Any</option><option value="pending">Waiting</option><option value="unverified">Unverified</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></div><button className="btn btn-dark btn-sm">Search</button></form>
    <p className="mt-3 text-sm">{total.toLocaleString("en")} shown by this filter. <Link className="font-bold underline" href={`/admin/export/organisations?${new URLSearchParams(base)}`}>Download CSV</Link>. To verify or reject, use <Link href="/admin/orgs" className="font-bold underline">Organisations</Link>.</p>
    <ul className="mt-3 space-y-2">{rows.map((o, i) => (<li key={o.id} className="card p-3"><Link href={`/admin/directory/${o.id}`} className="block"><p className="text-lg font-extrabold">{o.name} <span className="chip ml-1">{o.kind}</span> <span className={`chip ml-1 ${o.claimed ? "chip-ok" : "chip-warn"}`}>{o.claimed ? "registered" : "synced"}</span>{o.claimed && <span className={`chip ml-1 ${o.verification_status === "verified" ? "chip-ok" : "chip-warn"}`}>{o.verification_status}</span>}</p><p className="text-sm text-muted">{[o.city, o.state, countryName(o.country)].filter(Boolean).join(", ") || "location not set"} · {jobs[i]} live jobs · added {dateFmt(o.created_at)}</p></Link></li>))}
      {!rows.length && <li className="text-muted">Nothing matches.</li>}</ul>
    <div className="mt-4 flex items-center justify-between text-sm">{page > 1 ? <Link className="btn btn-line btn-sm" href={link(page - 1)}>← Previous</Link> : <span />}<span>Page {page} of {pages}</span>{page < pages ? <Link className="btn btn-line btn-sm" href={link(page + 1)}>Next →</Link> : <span />}</div></div>);
}
