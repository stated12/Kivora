import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { submitQuiz } from "../../actions";
import Flash from "@/components/Flash";
export const metadata = { title: "Quiz", robots: { index: false } };
export const dynamic = "force-dynamic";
/** The quiz is its own page. It opens only for an enrolled, signed-in learner who has finished every lesson. Correct answers never leave the server. */
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { slug } = await params; const sp = await searchParams; const me = await requireUser(`/learn/quiz/${slug}`);
  const { data: c } = await db().from("le_courses").select("id,title,pass_score,status,hosting").eq("slug", slug).eq("hosting", "kivora").maybeSingle(); if (!c || c.status !== "active") notFound();
  const { data: en } = await db().from("le_enrolments").select("id").eq("user_id", me.id).eq("course_id", c.id).maybeSingle(); if (!en) redirect(`/learn/courses/${slug}`);
  const { data: ls } = await db().from("le_lessons").select("id").eq("course_id", c.id); const { data: dn } = await db().from("le_progress").select("lesson_id").eq("user_id", me.id).in("lesson_id", (ls || []).map((x: any) => x.id));
  if ((ls || []).length && (dn || []).length < (ls || []).length) redirect(`/learn/study/${slug}?e=${encodeURIComponent("Mark every lesson as done to unlock the quiz.")}`);
  const { data: qs } = await db().from("le_questions").select("id,prompt,options").eq("course_id", c.id).order("sort").order("id"); if (!(qs || []).length) redirect(`/learn/study/${slug}`);
  return (<div className="wrap max-w-2xl py-8"><p className="text-sm"><Link href={`/learn/study/${slug}`} className="underline">Back to lessons</Link></p><h1 className="mt-1 text-2xl">Quiz: {c.title}</h1><p className="text-sm text-muted">{(qs || []).length} questions · pass mark {c.pass_score}% · answer all questions, then submit. You get a limited number of attempts per hour.</p><div className="mt-2"><Flash err={sp.e} ok={sp.ok} /></div>
    <form action={submitQuiz} className="mt-4 space-y-4"><input type="hidden" name="course" value={c.id} /><input type="hidden" name="slug" value={slug} />{(qs || []).map((q: any, i: number) => <fieldset key={q.id} className="card p-4"><legend className="px-1 text-sm font-extrabold">{i + 1}. {q.prompt}</legend>{(q.options as string[]).map((o, k) => <label key={k} className="mt-2 flex gap-2 text-sm"><input type="radio" name={`a${i}`} value={k} required className="mt-0.5" />{o}</label>)}</fieldset>)}<button className="btn btn-primary w-full">Submit answers</button></form></div>);
}
