import Link from "next/link";
import { requireUser, myCandidate } from "@/lib/session";
import { db } from "@/lib/db";
import { searchJobs } from "@/lib/jobs";
import { matchJobCandidate, LOCATION_LABEL } from "@/lib/match";
import JobCard from "@/components/JobCard";
import { APP_STATUS } from "@/lib/format";
export const metadata = { title: "My dashboard" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const sp = await searchParams; const p = await requireUser("/candidate"); const c: any = await myCandidate(p.id);
  const { data: apps } = await db().from("applications").select("id,status,created_at,job:kv_jobs(title,slug,org:kv_organisations(name))").eq("candidate_id", p.id).order("created_at", { ascending: false }).limit(5);
  const need = ["headline", "summary", "current_city", "experience_years", "expected_salary_paise", "max_commute_km"].filter((k) => !c || c[k] == null || c[k] === "").length + (c?.skills?.length ? 0 : 1) + (c?.work_modes?.length ? 0 : 1); const pct = c ? Math.max(10, Math.round(((8 - need) / 8) * 100)) : 0;
  let picks: any[] = [];
  if (c) { const r = await searchJobs({ city: c.current_city, lat: c.lat, lng: c.lng, radius: c.max_commute_km || 15 }).catch(() => ({ jobs: [] as any[] })); picks = r.jobs.map((j: any) => ({ j, m: matchJobCandidate(j, c, j.cat) })).sort((a: any, b: any) => (b.m.score ?? -1) - (a.m.score ?? -1)).slice(0, 6); }
  return (<div className="wrap py-8"><h1 className="text-3xl">Hello{p.full_name ? `, ${p.full_name.split(" ")[0]}` : ""}</h1>{sp.saved && <p className="notice notice-ok mt-3">Profile saved.</p>}
    <div className="mt-5 grid gap-4 md:grid-cols-3"><div className="card p-4"><p className="label">Profile</p>{c ? <><p className="text-2xl font-extrabold">{pct}% complete</p><div className="mt-2 h-2 overflow-hidden rounded bg-soft"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div></> : <p className="font-bold">Not started</p>}<Link href="/candidate/profile" className="btn btn-primary btn-sm mt-3">{c ? "Edit profile" : "Create profile"}</Link></div>
      <div className="card p-4"><p className="label">CV and profile</p><Link href="/candidate/cv-check" className="font-extrabold underline">Check my CV strength</Link></div><div className="card p-4"><p className="label">Availability</p><p className="text-lg font-extrabold">{c ? (c.availability || "open").replace("_", " ") : "Not set"}</p>{c?.availability_confirmed_at && <p className="text-xs text-muted">Confirmed {new Date(c.availability_confirmed_at).toLocaleDateString("en-IN")}</p>}</div>
      <div className="card p-4"><p className="label">Applications</p><p className="text-2xl font-extrabold">{(apps || []).length ? "Recent" : "None yet"}</p><Link href="/candidate/applications" className="text-sm font-bold underline">Track applications</Link></div></div>
    {(apps || []).length > 0 && <ul className="card mt-4 divide-y divide-line">{apps!.map((a: any) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"><span><b>{a.job?.title}</b> · {a.job?.org?.name}</span><span className="chip">{APP_STATUS[a.status]}</span></li>)}</ul>}
    <h2 className="mt-8 text-2xl">Jobs that fit your location</h2><p className="text-sm text-muted">Based on your city, map pin and commute limit. Scores are guides and unknown details are never counted against you.</p>
    {picks.length ? <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{picks.map(({ j, m }: any) => <div key={j.id}><JobCard j={j} dist={m.distanceKm} /><p className="mt-1 text-xs font-bold text-muted">{m.score == null ? "Add skills to see a match" : `${m.score}% match`} · {LOCATION_LABEL[m.location as keyof typeof LOCATION_LABEL]}</p></div>)}</div> : <div className="card mt-3 p-6 text-center"><p className="font-bold">No open jobs near you yet.</p><Link href="/jobs" className="btn btn-line btn-sm mt-3">Browse all jobs</Link></div>}</div>);
}
