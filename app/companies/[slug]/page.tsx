import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { searchJobs } from "@/lib/jobs";
import JobCard from "@/components/JobCard";
import { responseNote } from "@/lib/response";
export const dynamic = "force-dynamic";
async function load(slug: string) { const { data } = await db().from("organisations").select("id,name,slug,kind,about,website,city,state,verification_status,claimed").eq("slug", slug).maybeSingle(); return data; }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> { const o = await load((await params).slug).catch(() => null); return o ? { title: o.name, description: (o.about || `Open jobs at ${o.name}`).slice(0, 155) } : { title: "Not found" }; }
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const o = await load((await params).slug); if (!o) notFound();
  const { jobs } = await searchJobs({ orgId: o.id }); const resp = await responseNote(o.id);
  return (<div className="wrap py-8"><p className="kicker">{o.kind === "agency" ? "Recruitment agency" : "Employer"}</p><h1 className="text-3xl">{o.name}</h1><div className="mt-2 flex flex-wrap gap-2">{o.verification_status === "verified" ? <span className="chip chip-ok">Verified by Kivora</span> : <span className="chip chip-warn">Not yet verified</span>}{o.city && <span className="chip">{o.city}{o.state ? `, ${o.state}` : ""}</span>}</div>
    {o.claimed === false && <p className="mt-3 text-sm">Jobs here come from a licensed feed. <a href={`/companies/${o.slug}/claim`} className="font-bold underline">Work at {o.name}? Claim this page</a> to manage it and receive applications.</p>}
    {resp && <p className="mt-3 text-sm font-semibold text-brand-dark">{resp}</p>}
    {o.about && <p className="mt-4 max-w-2xl whitespace-pre-line text-[#33425a]">{o.about}</p>}{o.website && <a href={o.website.startsWith("http") ? o.website : `https://${o.website}`} className="mt-2 inline-block text-sm font-bold underline" rel="nofollow noopener noreferrer" target="_blank">Website</a>}
    <h2 className="mt-8 text-2xl">Open jobs ({jobs.length})</h2>{jobs.length ? <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{jobs.map((j: any) => <JobCard key={j.id} j={j} />)}</div> : <p className="card mt-3 p-6 text-center text-muted">No open jobs right now.</p>}</div>);
}
