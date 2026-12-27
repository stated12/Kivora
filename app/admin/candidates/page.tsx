import Link from "next/link";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/format";
import { countryName } from "@/lib/world";
export const dynamic = "force-dynamic";
export const metadata = { title: "Candidates (admin)", robots: { index: false } };
const PER = 50;
const clean = (s?: string) => (s || "").replace(/[,()%*\\"']/g, " ").trim().slice(0, 60);
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; p?: string; v?: string }> }) {
  const sp = await searchParams; const q = clean(sp.q); const page = Math.max(1, parseInt(sp.p || "1") || 1);
  let query = db().from("candidates").select("user_id,headline,current_city,country,experience_years,skills,availability,visible,updated_at", { count: "exact" });
  if (q) {
    const { data: pf } = await db().from("profiles").select("id").or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`).limit(200);
    const ids = (pf || []).map((x: any) => x.id);
    query = query.or(`headline.ilike.%${q}%,current_city.ilike.%${q}%${ids.length ? `,user_id.in.(${ids.join(",")})` : ""}`);
  }
  if (sp.v === "hidden") query = query.eq("visible", false); if (sp.v === "visible") query = query.eq("visible", true);
  const { data, count, error } = await query.order("updated_at", { ascending: false }).range((page - 1) * PER, page * PER - 1);
  const rows: any[] = data || []; const ids = rows.map((r) => r.user_id);
  const [{ data: profs }, { data: apps }] = await Promise.all([ids.length ? db().from("profiles").select("id,full_name,email,created_at").in("id", ids) : { data: [] }, ids.length ? db().from("applications").select("candidate_id").in("candidate_id", ids) : { data: [] }]);
  const P = new Map((profs || []).map((x: any) => [x.id, x])); const A = new Map<string, number>(); (apps || []).forEach((a: any) => A.set(a.candidate_id, (A.get(a.candidate_id) || 0) + 1));
  const total = count || 0, pages = Math.max(1, Math.ceil(total / PER)); const link = (p: number) => `/admin/candidates?${new URLSearchParams({ ...(q ? { q } : {}), ...(sp.v ? { v: sp.v } : {}), p: String(p) })}`;
  return (<div><h1 className="text-3xl">Candidates</h1><p className="mt-1 text-sm text-muted">{total.toLocaleString("en")} candidate profiles. Opening a profile or exporting is recorded in the audit log. <Link className="font-bold underline" href={`/admin/export/candidates${q ? "?q=" + encodeURIComponent(q) : ""}`}>Download CSV</Link></p>
    {error && <p className="notice notice-bad mt-3">{error.message}</p>}
    <form className="card mt-4 flex flex-wrap items-end gap-3 p-3"><div className="grow"><label className="label">Search name, email, phone, city or headline</label><input name="q" defaultValue={q} className="input" /></div><div><label className="label">Visibility</label><select name="v" defaultValue={sp.v || ""} className="input"><option value="">All</option><option value="visible">Visible to employers</option><option value="hidden">Hidden</option></select></div><button className="btn btn-dark btn-sm">Search</button></form>
    <ul className="mt-4 space-y-2">{rows.map((c) => { const p: any = P.get(c.user_id); return (<li key={c.user_id} className="card p-3"><Link href={`/admin/candidates/${c.user_id}`} className="block"><p className="text-lg font-extrabold">{p?.full_name || "No name"} <span className={`chip ml-1 ${c.visible ? "chip-ok" : "chip-warn"}`}>{c.visible ? "visible" : "hidden"}</span></p><p className="text-sm text-muted">{p?.email || "no email"} · {[c.current_city, countryName(c.country)].filter(Boolean).join(", ") || "location not set"}</p><p className="text-sm">{c.headline || "No headline"}</p><p className="mt-1 text-xs text-muted">{c.experience_years != null ? `${c.experience_years} yrs · ` : ""}{(c.skills || []).slice(0, 6).join(", ") || "no skills listed"} · {A.get(c.user_id) || 0} applications · joined {dateFmt(p?.created_at)}</p></Link></li>); })}
      {!rows.length && <li className="text-muted">No candidates match.</li>}</ul>
    <div className="mt-4 flex items-center justify-between text-sm">{page > 1 ? <Link className="btn btn-line btn-sm" href={link(page - 1)}>← Previous</Link> : <span />}<span>Page {page} of {pages}</span>{page < pages ? <Link className="btn btn-line btn-sm" href={link(page + 1)}>Next →</Link> : <span />}</div></div>);
}
