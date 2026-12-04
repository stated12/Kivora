import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPublicJob, isLive } from "@/lib/jobs";
import { getProfile, myCandidate, myOrgs } from "@/lib/session";
import { db } from "@/lib/db";
import { matchJobCandidate, LOCATION_LABEL } from "@/lib/match";
import { mapLink, validCoord } from "@/lib/geo";
import { EMP_TYPES, WORK_MODES, label, dayFmt, APP_STATUS } from "@/lib/format";
import { countryName, fromMinor, dayIn } from "@/lib/world";
import { salaryText } from "@/components/JobCard";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
import { applyToJob, toggleSave, reportJob } from "../actions";
import { responseNote } from "@/lib/response";
import JobViewBeacon from "@/components/JobViewBeacon";
import { SITE_URL } from "@/lib/env";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const j = await getPublicJob(slug).catch(() => null);
  if (!j || !isLive(j)) return { title: "Job not available", robots: { index: false } };
  return { title: `${j.title} at ${j.org?.name}`, description: (j.description || "").replace(/\s+/g, " ").slice(0, 155), alternates: { canonical: `/jobs/${j.slug}` } };
}
const ET: Record<string, string> = { full_time: "FULL_TIME", part_time: "PART_TIME", contract: "CONTRACTOR", temporary: "TEMPORARY", freelance: "CONTRACTOR", internship: "INTERN", apprenticeship: "OTHER" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { slug } = await params; const sp = await searchParams; const j = await getPublicJob(slug); if (!j) notFound(); const resp = j.source_type === "imported" ? null : await responseNote(j.org_id);
  const p = await getProfile(); const live = isLive(j);
  const isMember = p ? (await myOrgs(p.id)).some((o: any) => o.id === j.org_id) : false;
  if (!live && !isMember) notFound();
  const o = j.org || {};
  const [cand, qsRes, savedRes, appRes] = await Promise.all([p ? myCandidate(p.id) : null, db().from("job_questions").select("*").eq("job_id", j.id).order("sort"), p ? db().from("saved_jobs").select("job_id").eq("user_id", p.id).eq("job_id", j.id).maybeSingle() : null, p ? db().from("applications").select("status").eq("job_id", j.id).eq("candidate_id", p.id).maybeSingle() : null]);
  const qs = qsRes.data || []; const saved = !!savedRes?.data; const app = appRes?.data;
  const m = cand ? matchJobCandidate(j, cand, j.cat) : null;
  const fields: any[] = Array.isArray(j.cat?.fields) ? j.cat.fields : [];
  const ld = { "@context": "https://schema.org", "@type": "JobPosting", title: j.title, description: j.description, datePosted: j.published_at, validThrough: j.deadline || j.expires_at, employmentType: ET[j.employment_type] || "OTHER", hiringOrganization: { "@type": "Organization", name: j.represents_client && j.client_name ? j.client_name : o.name, sameAs: o.website || undefined }, identifier: { "@type": "PropertyValue", name: "Kivora", value: j.id },
    ...(j.work_mode === "remote" ? { jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: j.country || undefined } } : { jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", streetAddress: j.address, addressLocality: j.city, addressRegion: j.state, postalCode: j.postal_code, addressCountry: j.country } } }),
    ...(j.salary_min_paise || j.salary_max_paise ? { baseSalary: { "@type": "MonetaryAmount", currency: j.currency, value: { "@type": "QuantitativeValue", minValue: j.salary_min_paise ? fromMinor(j.salary_min_paise, j.currency) : undefined, maxValue: j.salary_max_paise ? fromMinor(j.salary_max_paise, j.currency) : undefined, unitText: (j.salary_period || "month").toUpperCase() } } } : {}) };
  return (<div className="wrap py-8">{live && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
    <Link href="/jobs" className="text-sm font-bold underline">← All jobs</Link>
    {!live && <p className="notice notice-info mt-3">Preview for your team: this job is "{j.status}" and is not visible to the public.</p>}
    <div className="mt-3 grid gap-6 lg:grid-cols-3"><div className="lg:col-span-2">
      {live && <JobViewBeacon id={j.id} />}
      {resp && <p className="text-xs font-semibold text-brand-dark">{resp}</p>}
      <div className="flex flex-wrap gap-1.5"><span className="chip">{label(EMP_TYPES, j.employment_type)}</span>{j.work_mode && <span className="chip">{label(WORK_MODES, j.work_mode)}</span>}{o.verification_status === "verified" ? <span className="chip chip-ok">Verified {o.kind === "agency" ? "agency" : "employer"}</span> : <span className="chip chip-warn">Not yet verified</span>}{j.cat && <span className="chip">{j.cat.name}</span>}</div>
      <h1 className="mt-3 text-3xl md:text-4xl">{j.title}</h1>
      <p className="mt-1 font-bold"><Link href={`/companies/${o.slug}`} className="underline">{o.name}</Link>{j.represents_client && j.client_name && <span className="ml-2 font-semibold text-muted">hiring for {j.client_name} (agency posting)</span>}</p>
      {j.represents_client && <p className="notice notice-info mt-3">This vacancy is posted by a recruitment agency on behalf of a client. Your profile is never sent to the client without your consent.</p>}
      {j.source_type === "imported" && <div className="notice notice-info mt-4">Source: <b>{j.source_name}</b> · <a className="underline" href={j.source_url} target="_blank" rel="nofollow noopener noreferrer">original listing</a> · originally published {dayIn(j.original_published_at)} · {j.source_verified_at ? `source checked by Kivora on ${dayIn(j.source_verified_at)}` : "provided by a licensed job feed; Kivora has not independently verified this vacancy"}</div>}
      <div className="card mt-5 grid gap-3 p-4 sm:grid-cols-2"><div><p className="label">Pay</p><p className="font-extrabold">{salaryText(j)}</p></div><div><p className="label">Openings</p><p className="font-extrabold">{j.openings}</p></div>
        {j.shifts && <div><p className="label">Shifts</p><p className="font-bold">{j.shifts}</p></div>}{j.workdays && <div><p className="label">Work days</p><p className="font-bold">{j.workdays}</p></div>}
        {(j.exp_min != null || j.exp_max != null) && <div><p className="label">Experience</p><p className="font-bold">{j.exp_min ?? 0}{j.exp_max != null ? ` to ${j.exp_max}` : "+"} years</p></div>}{j.education && <div><p className="label">Education</p><p className="font-bold">{j.education}</p></div>}
        {j.deadline && <div><p className="label">Apply by</p><p className="font-bold">{dayFmt(j.deadline)}{j.timezone ? ` (${j.timezone})` : ""}</p></div>}</div>
      <h2 className="mt-6 text-xl">About the role</h2><p className="mt-2 whitespace-pre-line leading-relaxed text-[#33425a]" lang={j.language || undefined}>{j.description}</p>{j.requirements && <><h2 className="mt-6 text-xl">Requirements</h2><p className="mt-2 whitespace-pre-line leading-relaxed text-[#33425a]" lang={j.language || undefined}>{j.requirements}</p></>}
      {j.skills?.length > 0 && <><h2 className="mt-6 text-xl">Essential skills</h2><div className="mt-2 flex flex-wrap gap-1.5">{j.skills.map((s: string) => <span key={s} className="chip">{s}</span>)}</div></>}
      {j.desirable_skills?.length > 0 && <><h2 className="mt-4 text-lg">Nice to have</h2><div className="mt-2 flex flex-wrap gap-1.5">{j.desirable_skills.map((s: string) => <span key={s} className="chip">{s}</span>)}</div></>}
      {fields.some((f) => j.category_fields?.[f.key]) && <><h2 className="mt-6 text-xl">Role details</h2><dl className="mt-2 grid gap-2 sm:grid-cols-2">{fields.filter((f) => j.category_fields?.[f.key]).map((f) => <div key={f.key} className="card p-3"><dt className="label">{f.label}</dt><dd className="font-bold">{j.category_fields[f.key] === "yes" ? "Yes" : j.category_fields[f.key] === "no" ? "No" : j.category_fields[f.key]}</dd></div>)}</dl></>}
      <h2 className="mt-6 text-xl">Where you will work</h2>
      <div className="card mt-2 p-4"><p className="font-bold">{[j.address, j.locality, j.city, j.state, j.postal_code, countryName(j.country)].filter(Boolean).join(", ") || (j.work_mode === "remote" ? "Remote role" : "Address on request")}</p>
        {validCoord(j.lat, j.lng) ? <a className="mt-1 inline-block text-sm font-bold underline" href={mapLink(j.lat, j.lng)} target="_blank" rel="noopener noreferrer">View map pin</a> : j.work_mode !== "remote" && <p className="mt-1 text-xs text-muted">The employer has not added a map pin yet.</p>}
        {(j.transport || j.accommodation || j.relocation_support) && <p className="mt-2 text-sm">{[j.transport && `Transport: ${j.transport}`, j.accommodation && "Accommodation provided", j.relocation_support && "Relocation support"].filter(Boolean).join(" · ")}</p>}</div>
    </div>
    <aside className="space-y-4"><div id="apply" className="card p-4">
      <Flash err={sp.e} ok={sp.ok} />
      {m && <div className="mb-3 rounded-xl bg-soft p-3"><p className="text-xs font-extrabold uppercase tracking-widest text-muted">Your match</p><p className="mt-1 text-2xl font-extrabold">{m.score == null ? "Not enough information" : `${m.score}%`}</p>{m.location !== "unknown" && <p className="text-sm font-bold">{LOCATION_LABEL[m.location]}{m.distanceKm != null ? ` · about ${m.distanceKm} km` : ""}</p>}
        <ul className="mt-2 space-y-1 text-xs">{m.dims.map((d) => <li key={d.key}><b>{d.label}:</b> {d.score == null ? "unknown" : `${Math.round(d.score * 100)}%`}. {d.note}</li>)}</ul><p className="mt-2 text-[11px] text-muted">A guide only. Missing details are shown as unknown, not as a mismatch. The employer decides.</p></div>}
      {!live ? <p className="font-bold">Not open for applications.</p> : j.apply_mode === "external" ? (<div><p className="font-extrabold">Apply on the employer's own site</p><p className="mt-1 text-xs text-muted">This vacancy was listed from {j.source_name}. Applications for it are not received by Kivora, so we cannot see or track them.</p><a href={j.apply_url} target="_blank" rel="nofollow noopener noreferrer" className="btn btn-primary mt-3 w-full">Go to the application page</a></div>) : isMember ? <p className="text-sm font-semibold">This is your organisation's job. <Link className="underline" href={`/org/jobs/${j.id}`}>Manage it</Link>.</p> : app ? <p className="font-bold">You applied. Status: <span className="chip chip-ok">{APP_STATUS[app.status] || app.status}</span> <Link className="block text-sm underline" href="/candidate/applications">Track your application</Link></p> : !p ? (<><p className="font-bold">Apply for free. Candidates never pay.</p><Link href={`/login?next=${encodeURIComponent("/jobs/" + j.slug)}`} className="btn btn-primary mt-3 w-full">Sign in to apply</Link><Link href="/register?type=candidate" className="btn btn-line mt-2 w-full">Create a free profile</Link></>) : !cand ? (<><p className="font-bold">Complete your profile first</p><p className="mt-1 text-sm text-muted">Employers see your skills, location and preferences so applications stay relevant.</p><Link href={`/candidate/profile?next=${encodeURIComponent("/jobs/" + j.slug)}`} className="btn btn-primary mt-3 w-full">Complete profile</Link></>) : (
        <form action={applyToJob} className="space-y-3"><input type="hidden" name="slug" value={j.slug} /><p className="font-extrabold">Apply for this job (free)</p>
          {qs.map((q: any) => <div key={q.id}><label className="label">{q.question}{q.required ? " *" : ""}</label>{q.kind === "yesno" ? <select name={"q_" + q.id} className="input" defaultValue=""><option value="">Choose</option><option>Yes</option><option>No</option></select> : q.kind === "choice" ? <select name={"q_" + q.id} className="input" defaultValue=""><option value="">Choose</option>{(q.options || []).map((x: string) => <option key={x}>{x}</option>)}</select> : <input name={"q_" + q.id} maxLength={500} className="input" />}</div>)}
          <div><label className="label">Message to the employer (optional)</label><textarea name="cover" maxLength={1500} className="input" /></div>
          <label className="flex items-start gap-2 text-xs"><input type="checkbox" name="consent" className="mt-0.5 h-4 w-4" /> <span>I agree to share my profile with {o.name} for this application. My phone number stays hidden unless I allow it.</span></label>
          <Submit className="btn btn-primary w-full" pending="Sending...">Submit application</Submit></form>)}
      {p && live && !isMember && <form action={toggleSave} className="mt-3"><input type="hidden" name="slug" value={j.slug} /><input type="hidden" name="job" value={j.id} /><button className="btn btn-line btn-sm w-full">{saved ? "Remove from saved" : "Save job"}</button></form>}</div>
      {o.about && <div className="card p-4"><p className="font-extrabold">About {o.name}</p><p className="mt-1 line-clamp-5 text-sm text-muted">{o.about}</p><Link href={`/companies/${o.slug}`} className="mt-2 inline-block text-sm font-bold underline">View profile</Link></div>}
      {p && live && !isMember && <details className="card p-4"><summary className="cursor-pointer text-sm font-bold">Report this job</summary><form action={reportJob} className="mt-3 space-y-2"><input type="hidden" name="slug" value={j.slug} /><input type="hidden" name="job" value={j.id} />
        <select name="reason" className="input" defaultValue=""><option value="">Reason</option><option>Asks for money or a fee</option><option>Misleading salary or location</option><option>Duplicate or fake job</option><option>Job is already filled</option><option>Other</option></select><textarea name="detail" maxLength={600} className="input" placeholder="Details (optional)" /><button className="btn btn-dark btn-sm">Send report</button></form></details>}
      <p className="text-xs text-muted">Never pay money to get a job. Kivora never charges candidates. <Link href="/safety" className="underline">Safety tips</Link></p></aside></div></div>);
}
