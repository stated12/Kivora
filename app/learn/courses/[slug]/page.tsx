import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getProfile } from "@/lib/session";
import { labelsFor, relatedJobs, LEVELS, pubUrl } from "@/lib/learn";
import { dayFmt } from "@/lib/format";
import { toggleBookmark, enrolCourse } from "../../actions";
import Flash from "@/components/Flash";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const { data: c } = await db().from("le_courses").select("title,summary,provider_name").eq("slug", slug).eq("status", "active").maybeSingle(); return c ? { title: `${c.title} (${c.provider_name})`, description: c.summary || undefined } : {}; }
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { slug } = await params; const sp = await searchParams; const { data: c } = await db().from("le_courses").select("*").eq("slug", slug).maybeSingle(); if (!c || c.status !== "active") notFound();
  const me = await getProfile().catch(() => null); const [jobs, { data: en }, { data: bm }, { data: src }, { data: revs }] = await Promise.all([relatedJobs(c.skills || []), me ? db().from("le_enrolments").select("status").eq("user_id", me.id).eq("course_id", c.id).maybeSingle() : { data: null }, me ? db().from("le_bookmarks").select("course_id").eq("user_id", me.id).eq("course_id", c.id).maybeSingle() : { data: null }, c.source_key ? db().from("le_sources").select("name,url").eq("key", c.source_key).maybeSingle() : { data: null }, db().from("le_reviews").select("rating,body,created_at").eq("course_id", c.id).eq("status", "visible").order("created_at", { ascending: false }).limit(10)]);
  const avg = revs?.length ? (revs.reduce((s: number, r: any) => s + r.rating, 0) / revs.length).toFixed(1) : null; const level = LEVELS.find((l) => l[0] === c.level)?.[1];
  return (<div className="wrap max-w-3xl py-8"><p className="text-sm"><Link href="/learn/courses" className="underline">Courses</Link></p><h1 className="mt-2 text-3xl">{c.title}</h1><p className="mt-1 font-semibold text-muted">{c.provider_name}</p><div className="mt-2"><Flash err={sp.e} ok={sp.ok} /></div>
    <p className="mt-3 flex flex-wrap gap-1">{labelsFor(c).map((l) => <span key={l} className="chip text-xs">{l}</span>)}</p>
    {c.summary && <p className="mt-4 text-lg">{c.summary}</p>}
    <dl className="card mt-4 grid gap-2 p-4 text-sm sm:grid-cols-2">{[["Duration", c.duration_text], ["Level", level], ["Language", c.language], ["Delivery", c.mode], ["Where", c.location], ["Fees", c.fee_note], ["Certificate", c.cert_note], ["Eligibility", c.eligibility]].filter(([, v]) => v).map(([k, v]) => <div key={k as string}><dt className="text-xs font-bold uppercase text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
    {c.outcomes?.length > 0 && <><h2 className="mt-5 text-xl">What you can learn</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{c.outcomes.map((o: string) => <li key={o}>{o}</li>)}</ul></>}
    {c.skills?.length > 0 && <p className="mt-4 flex flex-wrap gap-1 text-sm"><b className="mr-1">Skills:</b>{c.skills.map((s: string) => <span key={s} className="chip text-xs">{s}</span>)}</p>}
    <div className="mt-5 flex flex-wrap gap-2">{c.hosting === "kivora" ? (me ? <form action={enrolCourse}><input type="hidden" name="id" value={c.id} /><button className="btn btn-primary">{en ? "Continue learning" : "Enrol free on Kivora"}</button></form> : <Link href={`/login?next=/learn/courses/${slug}`} className="btn btn-primary">Sign in to enrol</Link>)
      : <a href={`/api/learn/out?id=${c.id}`} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-primary">Go to the official course page</a>}
      {me && <form action={toggleBookmark}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="slug" value={slug} /><button className="btn btn-line">{bm ? "Saved" : "Save"}</button></form>}
      {me && c.hosting !== "kivora" && <form action={enrolCourse}><input type="hidden" name="id" value={c.id} /><button className="btn btn-line">{en ? `Tracking: ${en.status.replace("_", " ")}` : "Track this course"}</button></form>}</div>
    {c.hosting !== "kivora" && <p className="mt-2 text-xs text-muted">You enrol and learn on the provider&apos;s site. Kivora cannot see your progress there. Progress you record here is self-reported until you add a credential with proof.</p>}
    <p className="mt-3 text-xs text-muted">Source: {src?.name || c.provider_name}. Details were last checked {c.last_verified_at ? dayFmt(c.last_verified_at) : "not yet"}. Fees and certificate terms can change; confirm them on the official page.{c.canonical_url ? <> <a href={c.canonical_url} target="_blank" rel="noopener noreferrer nofollow" className="underline">Source page</a></> : null}</p>
    <h2 className="mt-8 text-xl">Opportunities that use these skills</h2>{jobs.length ? <ul className="mt-2 space-y-2">{jobs.map((j: any) => <li key={j.id} className="card p-3 text-sm"><Link href={`/jobs/${j.slug}`} className="font-bold underline">{j.title}</Link> · {j.org?.name}{j.city ? ` · ${j.city}` : ""}</li>)}</ul> : <p className="mt-2 text-sm text-muted">No open vacancies on Kivora list these skills right now. Completing a course does not guarantee a job.</p>}
    {avg && <><h2 className="mt-8 text-xl">Learner reviews ({avg}/5)</h2><ul className="mt-2 space-y-2">{(revs || []).map((r: any, i: number) => <li key={i} className="card p-3 text-sm">{"★".repeat(r.rating)}{r.body ? ` ${r.body}` : ""}</li>)}</ul></>}</div>);
}
