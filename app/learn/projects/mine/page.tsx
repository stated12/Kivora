import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
export const metadata = { title: "My projects", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page() {
  const me = await requireUser("/learn/projects/mine"); const [{ data: mine }, { data: bids }] = await Promise.all([db().from("le_projects").select("id,title,status,review_note").eq("client_id", me.id).order("created_at", { ascending: false }), db().from("le_proposals").select("status,project:kv_le_projects(id,title,status)").eq("freelancer_id", me.id).order("created_at", { ascending: false })]);
  return (<div className="wrap max-w-2xl py-8"><h1 className="text-3xl">My projects</h1><h2 className="mt-4 text-xl">Posted by me</h2><ul className="mt-2 space-y-2 text-sm">{(mine || []).map((p: any) => <li key={p.id} className="card p-3"><Link className="font-bold underline" href={`/learn/projects/${p.id}`}>{p.title}</Link> · <span className="chip">{p.status}</span>{p.review_note && <p className="text-xs text-muted">{p.review_note}</p>}</li>)}{!(mine || []).length && <li className="text-muted">None.</li>}</ul>
    <h2 className="mt-6 text-xl">My proposals</h2><ul className="mt-2 space-y-2 text-sm">{(bids || []).filter((b: any) => b.project).map((b: any) => <li key={b.project.id} className="card p-3"><Link className="font-bold underline" href={`/learn/projects/${b.project.id}`}>{b.project.title}</Link> · proposal {b.status} · project {b.project.status}</li>)}{!(bids || []).length && <li className="text-muted">None.</li>}</ul></div>);
}
