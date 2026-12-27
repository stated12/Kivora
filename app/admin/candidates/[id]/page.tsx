import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { audit } from "@/lib/notify";
import { signedUrl } from "@/lib/upload";
import { dateFmt } from "@/lib/format";
import { countryName } from "@/lib/world";
export const dynamic = "force-dynamic";
export const metadata = { title: "Candidate (admin)", robots: { index: false } };
const J = (v: any) => (Array.isArray(v) ? v : []);
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const a = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data: c }, { data: p }, { data: apps }, { data: mem }] = await Promise.all([db().from("candidates").select("*").eq("user_id", id).maybeSingle(), db().from("profiles").select("*").eq("id", id).maybeSingle(), db().from("applications").select("id,status,created_at,job:kv_jobs(title,city,org:kv_organisations(name))").eq("candidate_id", id).order("created_at", { ascending: false }).limit(50), db().from("org_members").select("role,org:kv_organisations(id,name,kind)").eq("user_id", id)]);
  if (!c && !p) notFound();
  await audit(a.id, "admin_viewed_candidate", id);
  const cv = c?.cv_path ? await signedUrl(c.cv_path).catch(() => null) : null;
  const R = ([l, v]: [string, any]) => <div key={l} className="flex justify-between gap-4 border-b border-line py-1.5 text-sm"><span className="text-muted">{l}</span><span className="text-right font-bold">{v === null || v === undefined || v === "" ? "—" : String(v)}</span></div>;
  return (<div className="max-w-3xl"><Link href="/admin/candidates" className="text-sm font-bold underline">← All candidates</Link><h1 className="mt-2 text-3xl">{p?.full_name || "Candidate"}</h1><p className="text-sm text-muted">Role on account: {p?.role || "candidate"} · joined {dateFmt(p?.created_at)}</p>
    <div className="card mt-4 p-4"><h2 className="text-xl">Account</h2>{([["Email", p?.email], ["Phone", p?.phone], ["Country", countryName(p?.country)], ["Emails switched off", p?.email_optout ? "yes" : "no"]] as [string, any][]).map(R)}</div>
    {c ? <><div className="card mt-4 p-4"><h2 className="text-xl">Profile</h2>{([["Headline", c.headline], ["City", c.current_city], ["Locality", c.current_locality], ["Postal code", c.postal_code], ["Country", countryName(c.country)], ["Experience (years)", c.experience_years], ["Availability", c.availability], ["Work modes", (c.work_modes || []).join(", ")], ["Job types", (c.employment_types || []).join(", ")], ["Languages", (c.languages || []).join(", ")], ["Skills", (c.skills || []).join(", ")], ["Visible to employers", c.visible ? "yes" : "no"], ["Contact shared with employers", c.share_contact ? "yes" : "no"], ["Profile updated", dateFmt(c.updated_at)]] as [string, any][]).map(R)}{c.summary && <p className="mt-3 whitespace-pre-line text-sm">{c.summary}</p>}{cv ? <p className="mt-3"><a href={cv} target="_blank" rel="noopener noreferrer" className="text-sm font-bold underline">Open CV (10-minute link)</a></p> : <p className="mt-3 text-sm text-muted">No CV uploaded.</p>}</div>
      {J(c.experience).length > 0 && <div className="card mt-4 p-4"><h2 className="text-xl">Experience</h2><ul className="mt-2 space-y-2 text-sm">{J(c.experience).map((x: any, i: number) => <li key={i}><b>{x.title || x.role || "Role"}</b> · {x.company || x.employer || ""} <span className="text-muted">{[x.from || x.start, x.to || x.end].filter(Boolean).join(" to ")}</span></li>)}</ul></div>}
      {J(c.education).length > 0 && <div className="card mt-4 p-4"><h2 className="text-xl">Education</h2><ul className="mt-2 space-y-2 text-sm">{J(c.education).map((x: any, i: number) => <li key={i}><b>{x.degree || x.course || "Course"}</b> · {x.institution || x.school || ""} <span className="text-muted">{x.year || ""}</span></li>)}</ul></div>}</> : <p className="notice notice-info mt-4">This user has an account but has not built a candidate profile.</p>}
    {(mem || []).length > 0 && <div className="card mt-4 p-4"><h2 className="text-xl">Also belongs to</h2><ul className="mt-2 text-sm">{(mem || []).map((m: any, i: number) => m.org && <li key={i}><Link className="font-bold underline" href={`/admin/directory/${m.org.id}`}>{m.org.name}</Link> ({m.org.kind}, {m.role})</li>)}</ul></div>}
    <div className="card mt-4 p-4"><h2 className="text-xl">Applications ({(apps || []).length})</h2><ul className="mt-2 space-y-1 text-sm">{(apps || []).map((x: any) => <li key={x.id}><b>{x.job?.title || "Job"}</b> · {x.job?.org?.name} · {x.job?.city} <span className="chip ml-1">{x.status}</span> <span className="text-muted">{dateFmt(x.created_at)}</span></li>)}{!(apps || []).length && <li className="text-muted">No applications.</li>}</ul></div></div>);
}
