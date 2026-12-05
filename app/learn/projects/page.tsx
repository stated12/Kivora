import Link from "next/link";
import { db } from "@/lib/db";
import { rupees, dayFmt } from "@/lib/format";
export const metadata = { title: "Freelance projects", description: "Find freelance and gig projects posted by clients on Kivora." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const sp = await searchParams; let q = db().from("le_projects").select("id,title,category,skills,budget_paise,deadline,created_at").eq("status", "open").order("created_at", { ascending: false }).limit(60); if (sp.cat) q = q.eq("category", sp.cat); const { data } = await q;
  return (<div className="wrap py-8"><h1 className="text-3xl">Freelance projects</h1><p className="mt-1 text-muted">Clients post projects, freelancers send proposals. Free to browse and bid. Payment is agreed and made directly between client and freelancer; Kivora does not hold or protect money.</p><p className="mt-2 flex gap-2"><Link href="/learn/projects/new" className="btn btn-primary btn-sm">Post a project</Link><Link href="/learn/projects/mine" className="btn btn-line btn-sm">My projects</Link></p>
    {(data || []).length ? <ul className="mt-4 grid gap-3 md:grid-cols-2">{(data || []).map((p: any) => <li key={p.id} className="card p-4"><Link href={`/learn/projects/${p.id}`} className="font-extrabold hover:text-brand-dark">{p.title}</Link><p className="text-sm text-muted">{p.category}{p.budget_paise ? ` · Budget ${rupees(p.budget_paise)}` : ""}{p.deadline ? ` · By ${dayFmt(p.deadline)}` : ""}</p>{p.skills?.length > 0 && <p className="mt-1 text-xs">{p.skills.join(", ")}</p>}</li>)}</ul> : <div className="card mt-4 p-6 text-sm"><p className="font-bold">No open projects right now.</p><p className="mt-1 text-muted">Projects appear after Kivora approves them. Check back, or post your own.</p></div>}</div>);
}
