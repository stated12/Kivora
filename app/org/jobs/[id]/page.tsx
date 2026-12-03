import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrg, myOrgs } from "@/lib/session";
import { db } from "@/lib/db";
import JobForm from "@/components/JobForm";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
import { publishJob, jobStatus, duplicateJob, applicantStatus, saveInternalNote } from "../../actions";
import { APP_STATUS, dateFmt } from "@/lib/format";
import { LOCATION_LABEL } from "@/lib/match";
import { signedUrl } from "@/lib/upload";
export const dynamic = "force-dynamic";
const NEXT: Record<string, string[]> = { applied: ["under_review", "shortlisted", "rejected"], under_review: ["shortlisted", "rejected"], shortlisted: ["interview_scheduled", "rejected"], interview_scheduled: ["interview_completed", "no_show", "rejected"], interview_completed: ["selected", "rejected"], selected: ["offer_made", "rejected"], offer_accepted: ["no_show"] };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; ok?: string; tab?: string }> }) {
  const { id } = await params; const sp = await searchParams; const { p } = await requireOrg(`/org/jobs/${id}`); const orgs = await myOrgs(p.id);
  const { data: j } = await db().from("jobs").select("*, cat:kv_categories(*)").eq("id", id).maybeSingle(); if (!j) notFound();
  const org = orgs.find((o: any) => o.id === j.org_id); if (!org) notFound();   // membership check: other organisations' jobs are invisible
  const [{ data: apps }, { data: qs }] = await Promise.all([db().from("applications").select("*, cand:kv_candidates(*), prof:kv_profiles(full_name,phone)").eq("job_id", id).order("match_score", { ascending: false, nullsFirst: false }), db().from("job_questions").select("*").eq("job_id", id).order("sort")]);
  const ids = (apps || []).map((a: any) => a.id);
  const [{ data: ans }, { data: ev }] = ids.length ? await Promise.all([db().from("application_answers").select("*").in("application_id", ids), db().from("application_events").select("*").in("application_id", ids).order("created_at")]) : [{ data: [] }, { data: [] }];
  const cvs: Record<string, string | null> = {}; await Promise.all((apps || []).map(async (a: any) => { cvs[a.id] = a.cand?.visible !== false && a.cand?.cv_path ? await signedUrl(a.cand.cv_path) : null; }));
  const live = j.status === "published"; const edit = sp.tab === "edit";
  return (<div className="wrap py-8"><Link href="/org" className="text-sm font-bold underline">← Dashboard</Link>
    <div className="mt-2 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-3xl">{j.title}</h1><p className="text-sm text-muted">{j.cat?.name} · {[j.locality, j.city].filter(Boolean).join(", ")}</p></div><span className={`chip ${live ? "chip-ok" : "chip-warn"}`}>{j.status}</span></div>
    <div className="mt-3 space-y-2"><Flash err={sp.e} ok={sp.ok} /></div>
    <div className="mt-4 flex flex-wrap gap-2">
      {["draft", "submitted", "approved", "paused"].includes(j.status) && <form action={publishJob}><input type="hidden" name="id" value={j.id} /><Submit className="btn btn-primary btn-sm" pending="Publishing...">{j.status === "paused" ? "Resume (no post used)" : "Publish"}</Submit></form>}
      {live && <form action={jobStatus}><input type="hidden" name="id" value={j.id} /><input type="hidden" name="to" value="paused" /><button className="btn btn-line btn-sm">Pause</button></form>}
      {["published", "paused"].includes(j.status) && <form action={jobStatus}><input type="hidden" name="id" value={j.id} /><input type="hidden" name="to" value="filled" /><button className="btn btn-line btn-sm">Mark filled</button></form>}
      {["published", "paused", "draft", "expired", "submitted"].includes(j.status) && <form action={jobStatus}><input type="hidden" name="id" value={j.id} /><input type="hidden" name="to" value="closed" /><button className="btn btn-line btn-sm">Close</button></form>}
      {["closed", "expired", "filled", "published", "paused"].includes(j.status) && <form action={duplicateJob}><input type="hidden" name="id" value={j.id} /><button className="btn btn-line btn-sm">{["closed", "expired", "filled"].includes(j.status) ? "Reopen as new vacancy (uses a post)" : "Duplicate as draft"}</button></form>}
      <Link href={`/org/jobs/${j.id}?tab=${edit ? "applicants" : "edit"}`} className="btn btn-dark btn-sm">{edit ? "Back to applicants" : "Edit job"}</Link>{(live || j.status !== "draft") && <Link href={`/jobs/${j.slug}`} className="btn btn-line btn-sm">View public page</Link>}</div>
    {j.expires_at && live && <p className="mt-2 text-xs text-muted">Live until {dateFmt(j.expires_at)}. Source: {j.consumption_source}.</p>}
    {edit ? <div className="mt-6"><JobForm org={org} cat={j.cat} job={j} questions={qs || []} locked={(apps || []).length > 0} /></div> : (<>
      <h2 className="mt-8 text-2xl">Applicants <span className="chip ml-1">{(apps || []).length}</span></h2><p className="text-sm text-muted">Sorted by match. The score is a guide with reasons. Missing information is shown as unknown, never as a mismatch. You decide.</p>
      {(apps || []).length === 0 ? <p className="card mt-3 p-6 text-center text-muted">No applications yet.</p> : <ul className="mt-3 space-y-4">{apps!.map((a: any) => { const m = a.match_detail || {}; const c = a.cand || {}; const show = c.visible !== false; const myAns = (ans || []).filter((x: any) => x.application_id === a.id);
        return (<li key={a.id} id={`a-${a.id}`} className="card p-4 scroll-mt-24"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-lg font-extrabold">{a.prof?.full_name || "Candidate"}</p>{show && <p className="text-sm text-muted">{c.headline} · {c.current_locality ? c.current_locality + ", " : ""}{c.current_city}</p>}</div><div className="text-right"><span className="chip chip-ok">{APP_STATUS[a.status]}</span><p className="mt-1 text-xl font-extrabold">{a.match_score == null ? "Unknown" : `${a.match_score}%`}</p><p className="text-xs font-bold text-muted">{LOCATION_LABEL[(m.location || "unknown") as keyof typeof LOCATION_LABEL]}{m.distanceKm != null ? ` · ${m.distanceKm} km (straight line)` : ""}</p></div></div>
          {Array.isArray(m.dims) && <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">{m.dims.map((d: any) => <li key={d.key}><b>{d.label}:</b> {d.score == null ? "unknown" : `${Math.round(d.score * 100)}%`}. {d.note}</li>)}</ul>}
          {a.cover_note && <p className="mt-2 rounded-lg bg-soft p-2 text-sm">{a.cover_note}</p>}
          {myAns.length > 0 && <ul className="mt-2 text-sm">{myAns.map((x: any) => { const q = (qs || []).find((z: any) => z.id === x.question_id); return <li key={x.question_id}><b>{q?.question}</b> {x.answer}</li>; })}</ul>}
          {show && <p className="mt-2 text-xs">Skills: {(c.skills || []).join(", ") || "none listed"} · {c.experience_years != null ? `${c.experience_years} yrs` : "experience not stated"}{c.share_contact && a.prof?.phone ? ` · Phone: ${a.prof.phone}` : " · Phone hidden by the candidate"}{cvs[a.id] && <> · <a className="underline" href={cvs[a.id]!} target="_blank" rel="noopener noreferrer">CV (10-minute link)</a></>}</p>}
          {!show && <p className="mt-2 text-xs text-muted">This candidate chose to keep the full profile private. Only the application is shown.</p>}
          <ol className="mt-2 space-y-0.5 border-l-2 border-line pl-3 text-xs">{(ev || []).filter((e: any) => e.application_id === a.id).map((e: any) => <li key={e.id}><b>{APP_STATUS[e.to_status]}</b> <span className="text-muted">{dateFmt(e.created_at)} · {e.actor_role}</span></li>)}</ol>
          <p className="mt-3"><Link href={`/messages/${a.id}`} className="btn btn-dark btn-sm">Message and interview</Link></p>
          {(NEXT[a.status] || []).length > 0 && <form action={applicantStatus} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="app" value={a.id} /><input type="hidden" name="job" value={j.id} /><div><label className="label">Move to</label><select name="to" className="input !w-auto">{NEXT[a.status].map((s) => <option key={s} value={s}>{APP_STATUS[s]}</option>)}</select></div><div className="grow"><label className="label">Message the candidate sees (optional)</label><input name="note" maxLength={300} className="input" /></div><button className="btn btn-dark btn-sm">Update</button></form>}
          <form action={saveInternalNote} className="mt-2 flex flex-wrap items-end gap-2"><input type="hidden" name="app" value={a.id} /><input type="hidden" name="job" value={j.id} /><div className="grow"><label className="label">Internal note (never shown to the candidate)</label><input name="note" defaultValue={a.internal_note || ""} maxLength={1000} className="input" /></div><button className="btn btn-line btn-sm">Save note</button></form></li>); })}</ul>}</>)}</div>);
}
