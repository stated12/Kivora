import Link from "next/link";
import JobCard from "@/components/JobCard";
import GpsButton from "@/components/GpsButton";
import { searchJobs, listCategories, browseStats } from "@/lib/jobs";
import { EMP_TYPES, WORK_MODES } from "@/lib/format";
import { COUNTRIES, countryName, flag } from "@/lib/world";
import Sponsored from "@/components/Sponsored";
import { saveSearch } from "@/app/candidate/alerts/actions";
export const metadata = { title: "Find jobs", description: "Search genuine, location-checked vacancies from verified employers and agencies." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams; const cats = await listCategories().catch(() => []); const stats = await browseStats().catch(() => null);
  const area = sp.area === "world" ? "world" : sp.area === "country" ? "country" : "city"; const useCity = area === "city" ? sp.city : undefined; const useCountry = area === "world" ? undefined : sp.country;
  const lat = sp.lat ? Number(sp.lat) : null, lng = sp.lng ? Number(sp.lng) : null;
  const { jobs, dist, more } = await searchJobs({ q: sp.q, city: useCity, country: useCountry, alsoRemote: sp.remote === "1", cat: sp.cat, mode: sp.mode, type: sp.type, lat, lng, radius: Number(sp.radius) || 10, page: Number(sp.page) || 1 }).catch(() => ({ jobs: [] as any[], dist: {} as Record<string, number>, more: false }));
  const qs = (p: number) => { const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]); u.set("page", String(p)); return "/jobs?" + u.toString(); };
  return (<div className="wrap py-8"><h1 className="text-3xl">Find jobs</h1><p className="mt-1 text-muted">Jobs from every country, including remote roles. Sorted by newest, never by who paid.</p>
    <form className="card mt-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4"><input type="hidden" name="lat" defaultValue={sp.lat || ""} /><input type="hidden" name="lng" defaultValue={sp.lng || ""} />
      <div className="lg:col-span-2"><label className="label" htmlFor="q">Job title, skill or keyword</label><input id="q" name="q" defaultValue={sp.q || ""} className="input" /></div>
      <div><label className="label" htmlFor="country">Country</label><select id="country" name="country" defaultValue={sp.country || ""} className="input"><option value="">All countries</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
      <div><label className="label" htmlFor="city">City</label><input id="city" name="city" defaultValue={sp.city || ""} className="input" placeholder="Any city" /></div>
      <div><label className="label" htmlFor="cat">Category</label><select id="cat" name="cat" defaultValue={sp.cat || ""} className="input"><option value="">All categories</option>{cats.map((c: any) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
      <div><label className="label" htmlFor="mode">Work mode</label><select id="mode" name="mode" defaultValue={sp.mode || ""} className="input"><option value="">Any</option>{WORK_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div><label className="label" htmlFor="type">Job type</label><select id="type" name="type" defaultValue={sp.type || ""} className="input"><option value="">Any</option>{EMP_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div><label className="label" htmlFor="area">Search area</label><select id="area" name="area" defaultValue={area} className="input"><option value="city">This city only</option><option value="country">Whole country (ignore city)</option><option value="world">Anywhere in the world</option></select></div>
      <div className="flex items-end"><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="remote" value="1" defaultChecked={sp.remote === "1"} /> Also show remote jobs</label></div>
      <div className="flex flex-wrap items-end gap-2"><button className="btn btn-primary">Search</button><Link href="/jobs" className="btn btn-line">Reset</Link></div>
      <div className="sm:col-span-2 lg:col-span-4"><GpsButton label="Search near my location" />{lat != null ? <div className="mt-2 flex flex-wrap items-center gap-2"><label className="label !mb-0" htmlFor="radius">Within</label><select id="radius" name="radius" defaultValue={sp.radius || "10"} className="input !w-auto">{[3, 5, 10, 20, 40, 100, 250, 500].map((r) => <option key={r} value={r}>{r} km</option>)}</select><span className="text-xs font-semibold text-ok">of your shared location (straight line). Press Reset to clear.</span></div> : <p className="mt-1 text-xs text-muted">Distance search uses your location, only when you tap the button.</p>}</div></form>
    {!sp.q && !sp.cat && !sp.country && !sp.city && stats && stats.countries.length > 0 && <div className="mt-5"><p className="label">Browse by country</p><div className="flex flex-wrap gap-2">{stats.countries.slice(0, 20).map(([c, n]) => <Link key={c} href={`/jobs?country=${c}&area=country`} className="chip !px-3 !py-1.5 text-sm hover:bg-brand hover:text-white">{flag(c)} {countryName(c)} <b>{n}</b></Link>)}</div></div>}
    {(sp.q || sp.city || sp.cat || sp.country) && <form action={saveSearch} className="mt-3 flex flex-wrap items-center gap-2 text-sm"><input type="hidden" name="q" value={sp.q || ""} /><input type="hidden" name="city" value={sp.city || ""} /><input type="hidden" name="cat" value={sp.cat || ""} /><input type="hidden" name="country" value={sp.country || ""} /><input type="hidden" name="mode" value={sp.mode || ""} /><input type="hidden" name="type" value={sp.type || ""} /><input type="hidden" name="remote" value={sp.remote || ""} /><button className="btn btn-line btn-sm">Save this search as a job alert</button><span className="text-xs text-muted">Free. See new matches in your account.</span></form>}
    <Sponsored placement="jobs_top" country={useCountry || null} category={sp.cat || null} />
    <p className="mt-4 text-sm font-semibold text-muted">{jobs.length ? `${jobs.length} job${jobs.length === 1 ? "" : "s"} shown` : ""}</p>
    {jobs.length ? <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{jobs.map((j: any) => <JobCard key={j.id} j={j} dist={dist[j.id] ?? null} />)}</div> :
      <div className="card mt-4 p-8 text-center"><p className="font-bold">No open jobs match this search yet.</p><p className="mt-1 text-sm text-muted">Try fewer filters or a wider distance. Kivora only lists real, open vacancies, so a new area can be empty at first.</p><Link href="/register?type=candidate" className="btn btn-primary mt-4">Create a profile to be found</Link></div>}
    {more && <div className="mt-6 text-center"><Link href={qs((Number(sp.page) || 1) + 1)} className="btn btn-line">Next page</Link></div>}</div>);
}
