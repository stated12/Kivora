import Link from "next/link";
import { requireUser, myCandidate } from "@/lib/session";
import { cvCheck, keywordGap } from "@/lib/cvcheck";
export const metadata = { title: "CV and profile check", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ jd?: string }> }) {
  const sp = await searchParams; const p = await requireUser("/candidate/cv-check"); const c = await myCandidate(p.id);
  if (!c) return (<div className="wrap max-w-2xl py-10"><h1 className="text-3xl">CV and profile check</h1><p className="mt-3">Create your profile first. <Link href="/candidate/profile" className="underline">Complete your profile</Link>.</p></div>);
  const { score, checks } = cvCheck(c); const jd = (sp.jd || "").slice(0, 4000); const gap = jd.trim().length > 40 ? keywordGap(c, jd) : null;
  return (<div className="wrap max-w-3xl py-10"><h1 className="text-3xl">CV and profile check</h1><p className="mt-1 text-sm text-muted">An automatic checklist of common CV weaknesses. It is not AI and cannot promise interviews. Only add things that are true.</p>
    <div className="card mt-4 p-5"><p className="label">Profile strength</p><p className="text-4xl font-extrabold">{score}%</p><div className="mt-2 h-2 rounded bg-soft" role="progressbar" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}><div className="h-2 rounded bg-brand" style={{ width: `${score}%` }} /></div></div>
    <ul className="mt-4 space-y-2">{checks.map((k) => <li key={k.label} className="card flex gap-3 p-3 text-sm"><span aria-hidden className={`mt-0.5 font-extrabold ${k.ok ? "text-ok" : "text-warn"}`}>{k.ok ? "✓" : "!"}</span><div><b>{k.label}</b> <span className="sr-only">{k.ok ? "done" : "needs work"}</span>{!k.ok && <p className="text-muted">{k.tip}</p>}</div></li>)}</ul>
    <p className="mt-3"><Link href="/candidate/profile" className="btn btn-primary btn-sm">Edit my profile</Link> <Link href="/resources/how-to-write-a-cv-that-gets-read" className="btn btn-line btn-sm">Read: how to write a CV</Link></p>
    <h2 className="mt-8 text-2xl">Compare with a job</h2><p className="text-sm text-muted">Paste a job description to see which important words are missing from your profile. Add only the ones that truly describe you.</p>
    <form className="mt-2 space-y-2"><label className="label" htmlFor="jd">Job description</label><textarea id="jd" name="jd" rows={6} defaultValue={jd} className="input" /><button className="btn btn-dark btn-sm">Compare</button></form>
    {gap && <div className="card mt-4 p-4 text-sm"><p><b>Already in your profile:</b> {gap.have.join(", ") || "none of the top words"}</p><p className="mt-2"><b>Not found in your profile:</b> {gap.missing.join(", ") || "nothing important"}</p></div>}</div>);
}
