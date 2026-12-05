import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { SKILL_EVIDENCE, credTypeName, VERIF } from "@/lib/learn";
import { dayFmt } from "@/lib/format";
export const dynamic = "force-dynamic";
export const metadata = { title: "Skills profile" };
/** Public profile: only what the learner switched on. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const { data: p } = await db().from("le_profiles").select("*").eq("slug", slug).eq("public", true).maybeSingle(); if (!p) notFound();
  const [{ data: pr }, { data: sk }, { data: cr }] = await Promise.all([p.show_name ? db().from("profiles").select("full_name").eq("id", p.user_id).maybeSingle() : { data: null }, p.show_skills ? db().from("le_user_skills").select("skill,evidence").eq("user_id", p.user_id) : { data: [] }, p.show_credentials ? db().from("le_credentials").select("code,title,issuer_name,credential_type,issued_on,verification").eq("user_id", p.user_id).eq("public", true).eq("status", "valid") : { data: [] }]);
  return (<div className="wrap max-w-2xl py-10"><h1 className="text-3xl">{pr?.full_name || "Kivora learner"}</h1>{p.headline && <p className="mt-1 text-lg font-semibold text-muted">{p.headline}</p>}<p className="mt-1 text-sm text-muted">{[p.city, p.goal_role && `Looking for: ${p.goal_role}`, p.open_to_work && "Open to opportunities"].filter(Boolean).join(" · ")}</p>
    {p.about && <p className="mt-4 whitespace-pre-line">{p.about}</p>}
    {(sk || []).length > 0 && <><h2 className="mt-6 text-xl">Skills</h2><p className="mt-2 flex flex-wrap gap-1 text-sm">{(sk || []).map((s: any) => <span key={s.skill} className="chip text-xs">{s.skill} · {SKILL_EVIDENCE[s.evidence]}</span>)}</p></>}
    {(cr || []).length > 0 && <><h2 className="mt-6 text-xl">Credentials</h2><ul className="mt-2 space-y-2">{(cr || []).map((c: any) => <li key={c.code} className="card p-3 text-sm"><b>{c.title}</b> · {c.issuer_name}<p className="text-xs text-muted">{credTypeName(c.credential_type)} · {dayFmt(c.issued_on)} · {VERIF[c.verification]} · <Link className="underline" href={`/learn/verify/${c.code}`}>Verify</Link></p></li>)}</ul></>}
    <p className="mt-6 text-xs text-muted">Skill and credential labels show how each claim was checked. &quot;Declared&quot; means the person added it themselves.</p></div>);
}
