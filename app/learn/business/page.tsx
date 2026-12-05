import Link from "next/link";
import { db } from "@/lib/db";
import { RESOURCE_KINDS } from "@/lib/learn";
import { dayFmt } from "@/lib/format";
export const metadata = { title: "Start a business", description: "Official sources, guides and mentors for starting a small business in India." };
export const dynamic = "force-dynamic";
export default async function Page() {
  const [{ data: rs }, { data: cs }] = await Promise.all([db().from("le_resources").select("*").eq("active", true).order("kind").order("title"), db().from("le_courses").select("slug,title,provider_name").eq("status", "active").eq("category_slug", "entrepreneurship").limit(8)]);
  return (<div className="wrap max-w-3xl py-8"><h1 className="text-3xl">Start a business</h1><p className="mt-1 text-muted">Learn, find a mentor and check official sources. Kivora never promises funding, loans, eligibility or government benefits. Always confirm details on the official site.</p>
    <div className="mt-3 flex gap-2"><Link href="/learn/mentors" className="btn btn-line btn-sm">Find a mentor</Link><Link href="/learn/courses?cat=entrepreneurship" className="btn btn-line btn-sm">Entrepreneurship courses</Link><Link href="/local" className="btn btn-line btn-sm">List a local service</Link></div>
    {(cs || []).length > 0 && <><h2 className="mt-6 text-xl">Courses</h2><ul className="mt-2 space-y-1 text-sm">{(cs || []).map((c: any) => <li key={c.slug}><Link className="underline" href={`/learn/courses/${c.slug}`}>{c.title}</Link> · {c.provider_name}</li>)}</ul></>}
    <h2 className="mt-6 text-xl">Official resources</h2>{(rs || []).length ? RESOURCE_KINDS.map(([k, l]) => { const items = (rs || []).filter((r: any) => r.kind === k); return items.length ? <section key={k} className="mt-3"><h3 className="font-extrabold">{l}</h3><ul className="mt-1 space-y-2">{items.map((r: any) => <li key={r.id} className="card p-3 text-sm"><a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="font-bold text-brand-dark underline">{r.title}</a> · {r.source_name}{r.summary && <p className="mt-1">{r.summary}</p>}<p className="mt-1 text-xs text-muted">{r.last_reviewed ? `Last reviewed by Kivora: ${dayFmt(r.last_reviewed)}` : "Not yet reviewed by Kivora. Check the official page."}</p></li>)}</ul></section> : null; }) : <div className="card mt-2 p-5 text-sm"><p className="font-bold">Official resources are being added.</p><p className="mt-1 text-muted">Each entry will link to the official source with a last-reviewed date.</p></div>}</div>);
}
