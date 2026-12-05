import Link from "next/link";
import { db } from "@/lib/db";
import { searchCourses, labelsFor, LEVELS, MODES } from "@/lib/learn";
import { ensureStarterCourses } from "@/lib/learn-starter";
export const metadata = { title: "Courses", description: "Search free and paid courses from official providers and Kivora-hosted trainers." };
export const dynamic = "force-dynamic";
type SP = { q?: string; cat?: string; fee?: string; mode?: string; level?: string; cert?: string; src?: string; hosting?: string; page?: string };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; await ensureStarterCourses(); const [r, { data: cats }, { data: srcs }] = await Promise.all([searchCourses({ ...sp, page: Number(sp.page) || 1 }), db().from("le_categories").select("slug,name").eq("active", true).order("sort"), db().from("le_sources").select("key,name").eq("enabled", true).order("sort")]);
  const qs = (o: Record<string, string | number>) => { const u = new URLSearchParams(); Object.entries({ ...sp, ...o }).forEach(([k, v]) => { if (v) u.set(k, String(v)); }); return "/learn/courses?" + u.toString(); };
  const sel = (n: string, opts: [string, string][], ph: string) => <select name={n} defaultValue={(sp as any)[n] || ""} className="input" aria-label={ph}><option value="">{ph}</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  return (<div className="wrap py-8"><h1 className="text-3xl">Courses</h1>
    <form className="card mt-4 grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4"><input name="q" defaultValue={sp.q} placeholder="Skill, subject or provider" className="input sm:col-span-2" aria-label="Search" />{sel("cat", (cats || []).map((c: any) => [c.slug, c.name]), "All subjects")}{sel("src", (srcs || []).map((c: any) => [c.key, c.name]), "All providers")}
      {sel("fee", [["free", "Free to learn"], ["paid", "Paid"]], "Free or paid")}{sel("mode", MODES, "Any delivery")}{sel("level", LEVELS, "Any level")}{sel("cert", [["yes", "Has a certificate"]], "Certificate")}<button className="btn btn-primary">Search</button></form>
    <p className="mt-3 text-sm text-muted">{r.total.toLocaleString("en-IN")} course{r.total === 1 ? "" : "s"} found</p>
    {r.total === 0 ? <div className="card mt-4 p-6 text-sm"><p className="font-bold">No courses match these filters.</p><p className="mt-1 text-muted">Try fewer filters or a broader word. You can also open an <Link href="/learn" className="underline">official provider catalogue</Link> directly.</p></div>
      : <ul className="mt-3 grid gap-3 md:grid-cols-2">{r.rows.map((c: any) => <li key={c.id} className="card p-4"><Link href={`/learn/courses/${c.slug}`} className="font-extrabold hover:text-brand-dark">{c.title}</Link><p className="text-sm text-muted">{c.provider_name}{c.duration_text ? ` · ${c.duration_text}` : ""}{c.level ? ` · ${c.level}` : ""}</p>{c.summary && <p className="mt-1 line-clamp-2 text-sm">{c.summary}</p>}<p className="mt-2 flex flex-wrap gap-1">{labelsFor(c).map((l) => <span key={l} className="chip text-xs">{l}</span>)}</p></li>)}</ul>}
    {r.pages > 1 && <div className="mt-5 flex items-center justify-between text-sm font-bold">{r.page > 1 ? <Link href={qs({ page: r.page - 1 })} className="btn btn-line btn-sm">Previous</Link> : <span />}<span>Page {r.page} of {r.pages}</span>{r.page < r.pages ? <Link href={qs({ page: r.page + 1 })} className="btn btn-line btn-sm">Next</Link> : <span />}</div>}</div>);
}
