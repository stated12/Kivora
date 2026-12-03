import Link from "next/link";
import { requireOrg } from "@/lib/session";
import { db } from "@/lib/db";
import { COUNTRIES } from "@/lib/world";
import { inviteCandidate } from "./actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "Find candidates", robots: { index: false } };
export const dynamic = "force-dynamic";
const safe = (s: string) => s.replace(/[^\p{L}\p{N} .,+#-]/gu, "").trim().slice(0, 60);
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; skill?: string; city?: string; cat?: string; exp?: string }> }) {
  const sp = await searchParams; const { org } = await requireOrg("/org/candidates"); const verified = org.verification_status === "verified";
  const [{ data: cats }, { data: myJobs }] = await Promise.all([db().from("categories").select("id,name,slug").order("name"), db().from("jobs").select("id,title").eq("org_id", org.id).eq("status", "published").gt("expires_at", new Date().toISOString())]);
  let rows: any[] = []; const any = sp.skill || sp.city || sp.cat;
  if (any) {
    let q = db().from("candidates").select("user_id,headline,summary,current_city,skills,experience_years,availability,work_modes,languages,category_ids").eq("visible", true).in("availability", ["active", "open", "interviewing", "from_date"]);
    if (sp.skill && safe(sp.skill)) q = q.contains("skills", [safe(sp.skill)]);
    if (sp.city && safe(sp.city)) q = q.ilike("current_city", `%${safe(sp.city)}%`);
    if (sp.cat) { const c = (cats || []).find((x: any) => x.slug === sp.cat); if (c) q = q.contains("category_ids", [c.id]); }
    if (sp.exp && Number(sp.exp) > 0) q = q.gte("experience_years", Number(sp.exp));
    const { data } = await q.order("updated_at", { ascending: false }).limit(30); rows = data || [];
  }
  const qs = new URLSearchParams(Object.entries({ skill: sp.skill, city: sp.city, cat: sp.cat, exp: sp.exp }).filter(([, v]) => v) as [string, string][]).toString();
  return (<div className="wrap max-w-3xl py-8"><h1 className="text-3xl">Find candidates</h1><p className="mt-1 text-sm text-muted">Only candidates who chose to be visible appear here. You see their professional profile, never contact details or CVs. Invite someone to apply and they decide whether to.</p>
    <div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>{!verified && <p className="notice notice-info mt-2">You can search now. Inviting candidates needs a verified organisation.</p>}{!myJobs?.length && verified && <p className="notice notice-info mt-2">Publish a job first, so you can invite people to it.</p>}
    <form className="card mt-3 grid gap-3 p-4 sm:grid-cols-2"><div><label className="label">Skill</label><input name="skill" defaultValue={sp.skill || ""} maxLength={60} className="input" placeholder="e.g. Excel" /></div><div><label className="label">City</label><input name="city" defaultValue={sp.city || ""} maxLength={60} className="input" /></div>
      <div><label className="label">Field</label><select name="cat" defaultValue={sp.cat || ""} className="input"><option value="">Any</option>{(cats || []).map((c: any) => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></div><div><label className="label">Minimum years of experience</label><input name="exp" type="number" min={0} max={40} defaultValue={sp.exp || ""} className="input" /></div><div className="sm:col-span-2"><button className="btn btn-primary">Search</button></div></form>
    {any ? <p className="mt-4 text-sm font-semibold text-muted">{rows.length ? `${rows.length} candidate${rows.length > 1 ? "s" : ""} shown` : "No visible candidates match. Try fewer filters."}</p> : <p className="mt-4 text-sm text-muted">Enter a skill, city or field to search.</p>}
    <ul className="mt-2 space-y-3">{rows.map((c: any) => <li key={c.user_id} className="card p-4"><b>{c.headline || "Candidate"}</b><p className="text-sm text-muted">{c.current_city || "Location not given"} · {c.experience_years != null ? `${c.experience_years} yrs` : "experience not stated"} · {String(c.availability).replace(/_/g, " ")}</p>{c.summary && <p className="mt-1 text-sm">{String(c.summary).slice(0, 220)}</p>}<p className="mt-1 text-xs">Skills: {(c.skills || []).slice(0, 10).join(", ") || "none listed"}</p>
      {verified && myJobs?.length ? <form action={inviteCandidate} className="mt-2 flex flex-wrap items-end gap-2"><input type="hidden" name="cand" value={c.user_id} /><input type="hidden" name="qs" value={qs} /><div><label className="label">Invite to</label><select name="job" className="input !w-auto">{myJobs.map((j: any) => <option key={j.id} value={j.id}>{j.title}</option>)}</select></div><div className="grow"><label className="label">Short message (optional)</label><input name="message" maxLength={300} className="input" /></div><Submit className="btn btn-dark btn-sm" pending="Sending...">Invite to apply</Submit></form> : null}</li>)}</ul></div>);
}
