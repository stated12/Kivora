import Link from "next/link";
import { db } from "@/lib/db";
export const metadata = { title: "Mentors", description: "Free career and business guidance sessions with reviewed mentors." };
export const dynamic = "force-dynamic";
export default async function Page() {
  const { data } = await db().from("le_mentors").select("id,name,headline,topics,mode,city,verified").eq("status", "approved").order("verified", { ascending: false }).order("created_at");
  return (<div className="wrap py-8"><h1 className="text-3xl">Mentors</h1><p className="mt-1 text-muted">Free guidance sessions on careers, business and skills. Every mentor is reviewed. &quot;Credentials checked&quot; appears only after Kivora has seen proof.</p><p className="mt-2"><Link href="/learn/mentors/apply" className="btn btn-line btn-sm">Become a mentor</Link></p>
    {(data || []).length ? <ul className="mt-4 grid gap-3 md:grid-cols-2">{(data || []).map((m: any) => <li key={m.id} className="card p-4"><Link href={`/learn/mentors/${m.id}`} className="font-extrabold hover:text-brand-dark">{m.name}</Link>{m.verified && <span className="chip chip-ok ml-2 text-xs">Credentials checked</span>}<p className="text-sm">{m.headline}</p><p className="mt-1 text-xs text-muted">{(m.topics || []).join(", ")} · {m.mode}{m.city ? ` · ${m.city}` : ""}</p></li>)}</ul> : <div className="card mt-4 p-6 text-sm"><p className="font-bold">No mentors are listed yet.</p><p className="mt-1 text-muted">Mentors are added only after review. If you can guide others, apply above.</p></div>}</div>);
}
