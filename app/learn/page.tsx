import Link from "next/link";
import { db } from "@/lib/db";
import Image from "next/image";
import LearnBrand from "@/components/LearnBrand";
import { ensureStarterCourses } from "@/lib/learn-starter";
import { getProfile } from "@/lib/session";
export const metadata = { title: "Learn & Earn", description: "Learn a skill, show what you can do, find work, and grow. Courses from official providers, credentials you control, jobs, local services, mentors and freelance projects on Kivora." };
export const dynamic = "force-dynamic";
const STEPS = ["Learn", "Build skills", "Show your ability", "Get credentials", "Find opportunities", "Start work", "Earn", "Grow"];
export default async function Page() {
  await ensureStarterCourses();
  const me = await getProfile().catch(() => null);
  const [{ data: cats, error: catErr }, { data: srcs }, { count }] = await Promise.all([db().from("le_categories").select("slug,name").eq("active", true).order("sort"), db().from("le_sources").select("key,name,catalogue_url,terms_note,last_count,method").eq("enabled", true).neq("key", "csv").neq("key", "provider").order("sort"), db().from("le_courses").select("id", { count: "exact", head: true }).eq("status", "active")]);
  return (<div className="wrap py-8">{me?.isAdmin && (catErr || !cats?.length) && <p className="notice notice-bad mb-4 text-sm">Admin note: the Learn & Earn tables are missing or empty in the database this site uses{catErr ? ` (${catErr.message.slice(0, 80)})` : ""}. Open the Supabase project that matches this site and run 15_learn_a.sql then 15_learn_b.sql. Courses load by themselves after that.</p>}<LearnBrand />
    <Image src="/images/learn/nari-shakti-banner.jpg" alt="Orivana Nari Shakti: Dignity, Independence, Leadership" width={1200} height={800} className="mt-4 w-full rounded-2xl border border-line" priority /><h1 className="mt-6 text-3xl md:text-4xl">Learn a skill. Prove it. Find work. Earn.</h1>
    <p className="mt-2 max-w-2xl text-muted">One Kivora profile for learning, jobs, freelancing and local services. Learning is free to discover. Applying for jobs is free. Nobody pays to be listed.</p>
    <ol className="mt-5 flex flex-wrap gap-2 text-xs font-extrabold">{STEPS.map((s, i) => <li key={s} className="chip">{i + 1}. {s}</li>)}</ol>
    <form action="/learn/courses" className="card mt-6 flex flex-wrap gap-2 p-3"><input name="q" placeholder="Search skill, subject or provider" className="input min-w-0 grow" aria-label="Search courses" /><button className="btn btn-primary">Search courses</button></form>
    <p className="mt-2 text-sm text-muted">{count ? `${count.toLocaleString("en-IN")} verified course listings` : "Course listings are being added by Kivora admins from official provider catalogues."} Each shows where it came from and when it was last checked.</p>
    <h2 className="mt-8 text-xl">Browse by subject</h2>
    <div className="mt-3 flex flex-wrap gap-2">{(cats || []).map((c: any) => <Link key={c.slug} href={`/learn/courses?cat=${c.slug}`} className="chip !px-3 !py-2 text-sm hover:bg-brand hover:text-white">{c.name}</Link>)}</div>
    <h2 className="mt-8 text-xl">Official learning catalogues</h2><p className="text-sm text-muted">Open the provider&apos;s own catalogue any time. Kivora lists courses from these sources only as permitted, and you enrol on the provider&apos;s site.</p>
    <ul className="mt-3 grid gap-3 sm:grid-cols-2">{(srcs || []).map((s: any) => <li key={s.key} className="card p-4 text-sm"><p className="font-extrabold">{s.name}</p><p className="mt-1 text-muted">{s.terms_note}</p><div className="mt-2 flex flex-wrap items-center gap-3"><a href={s.catalogue_url} target="_blank" rel="noopener noreferrer" className="font-bold text-brand-dark underline">Open official catalogue</a>{s.last_count ? <Link href={`/learn/courses?src=${s.key}`} className="underline">{s.last_count} listed on Kivora</Link> : <span className="text-xs text-muted">Not yet synced to Kivora</span>}</div></li>)}</ul>
    <div className="mt-8 grid gap-3 sm:grid-cols-3">{[["/learn/mentors", "Talk to a mentor", "Free guidance sessions with reviewed mentors."], ["/learn/projects", "Find freelance work", "Projects posted by clients. Send a proposal."], ["/jobs", "Jobs and internships", "Free to apply. Skills on your profile show why a job fits."]].map(([h, t, d]) => <Link key={h} href={h} className="card block p-4 hover:border-brand"><p className="font-extrabold">{t}</p><p className="mt-1 text-sm text-muted">{d}</p></Link>)}</div>
    <p className="mt-8 text-xs text-muted">Kivora is not an accredited certification authority. A Kivora-hosted certificate names the training provider that issued it. Course completion does not guarantee a job, interview or income, and is not a licence to practise a regulated trade or profession.</p></div>);
}
