import Link from "next/link";
import JobCard from "@/components/JobCard";
import GpsButton from "@/components/GpsButton";
import { searchJobs, listCategories } from "@/lib/jobs";
import { EMP_TYPES, WORK_MODES } from "@/lib/format";
import { COUNTRIES } from "@/lib/world";
export const metadata = { title: "Find jobs", description: "Search genuine, location-checked vacancies from verified employers and agencies." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams; const cats = await listCategories().catch(() => []);
  const lat = sp.lat ? Number(sp.lat) : null, lng = sp.lng ? Number(sp.lng) : null;
  const { jobs, dist, more } = await searchJobs({ q: sp.q, city: sp.city, country: sp.country, cat: sp.cat, mode: sp.mode, type: sp.type, lat, lng, radius: Number(sp.radius) || 10, page: Number(sp.page) || 1 }).catch(() => ({ jobs: [] as any[], dist: {} as Record<string, number>, more: false }));
  const qs = (p: number) => { const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]); u.set("page", String(p)); return "/jobs?" + u.toString(); };
  return (<div className="wrap py-8"><h1 className="text-3xl">Find jobs</h1><p className="mt-1 text-muted">Jobs from every country, including remote roles. Sorted by newest, never by who paid.</p>
    <form className="card mt-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4"><input type="hidden" name="lat" defaultValue={sp.lat || ""} /><input type="hidden" name="lng" defaultValue={sp.lng || ""} />
      <div className="lg:col-span-2"><label className="label" htmlFor="q">Job title, skill or keyword</label><input id="q" name="q" defaultValue={sp.q || ""} className="input" /></div>
      <div><label className="label" htmlFor="country">Country</label><select id="country" name="country" defaultValue={sp.country || ""} className="input"><option value="">All countries</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
      <div><label className="label" htmlFor="city">City</label><input id="city" name="city" defaultValue={sp.city || ""} className="input" placeholder="Any city" /></div>
      <div><label className="label" htmlFor="cat">Category</label><select id="cat" name="cat" defaultValue={sp.cat || ""} className="input"><option value="">All categories</option>{cats.map((c: any) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
      <div><label className="label" htmlFor="mode">Work mode</label><select id="mode" name="mode" defaultValue={sp.mode || ""} className="input"><option value="">Any</option>{WORK_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div><label className="label" htmlFor="type">Job type</label><select id="type" name="type" defaultValue={sp.type || ""} className="input"><option value="">Any</option>{EMP_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div><label className="label" htmlFor="radius">Within (km, straight line)</label><select id="radius" name="radius" defaultValue={sp.radius || "10"} className="input">{[3, 5, 10, 20, 40].map((r) => <option key={r} value={r}>{r} km</option>)}</select></div>
      <div className="flex flex-wrap items-end gap-2"><button className="btn btn-primary">Search</button><Link href="/jobs" className="btn btn-line">Reset</Link></div>
      <div className="sm:col-span-2 lg:col-span-4"><GpsButton label="Search near my location" />{lat != null && <p className="mt-1 text-xs font-semibold text-ok">Showing jobs within {sp.radius || 10} km of your shared location. Press Reset to clear it.</p>}</div></form>
    <p className="mt-4 text-sm font-semibold text-muted">{jobs.length ? `${jobs.length} job${jobs.length === 1 ? "" : "s"} shown` : ""}</p>
    {jobs.length ? <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{jobs.map((j: any) => <JobCard key={j.id} j={j} dist={dist[j.id] ?? null} />)}</div> :
      <div className="card mt-4 p-8 text-center"><p className="font-bold">No open jobs match this search yet.</p><p className="mt-1 text-sm text-muted">Try fewer filters or a wider distance. Kivora only lists real, open vacancies, so a new area can be empty at first.</p><Link href="/register?type=candidate" className="btn btn-primary mt-4">Create a profile to be found</Link></div>}
    {more && <div className="mt-6 text-center"><Link href={qs((Number(sp.page) || 1) + 1)} className="btn btn-line">Next page</Link></div>}</div>);
}
