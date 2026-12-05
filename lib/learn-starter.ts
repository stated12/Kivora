import { db } from "@/lib/db";
import { STARTER } from "@/lib/learn-seed/index";
/** Deterministic shuffle so the correct answer is not always first. Returns options and the index of the correct one. */
export function place(opts: string[], seed: string) {
  const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
  const order = opts.map((o, i) => ({ o, i, k: h(seed + "|" + i) })).sort((a, b) => a.k - b.k);
  return { options: order.map((x) => x.o), correct: order.findIndex((x) => x.i === 0) };
}
const words = (t: string) => t.trim().split(/\s+/).length;
export async function seedStarterCourses() {
  let added = 0, skipped = 0; const errs: string[] = [];
  const { data: ex } = await db().from("le_courses").select("slug").in("slug", STARTER.map((s) => s.slug)); const have = new Set((ex || []).map((r: any) => r.slug));
  for (const s of STARTER) {
    if (have.has(s.slug)) { skipped++; continue; }
    const mins = s.lessons.map((l) => Math.max(3, Math.ceil(words(l[1]) / 130))); const total = mins.reduce((a, b) => a + b, 0) + 5;
    const { data: c, error } = await db().from("le_courses").insert({ slug: s.slug, provider_name: "Kivora Learn", title: s.title, summary: s.summary, category_slug: s.cat, language: "English", mode: "online", level: s.level, duration_text: `About ${total} minutes`, fee_type: "free", fee_note: "Free on Kivora", cert_type: "free", cert_note: "Kivora completion certificate with a public verification code. It is not a government or university qualification.", hosting: "kivora", outcomes: s.outcomes, skills: s.skills, status: "active", last_verified_at: new Date().toISOString(), pass_score: 60 }).select("id").single();
    if (error || !c) { errs.push(`${s.slug}: ${error?.message?.slice(0, 80) || "failed"}`); continue; }
    const e1 = (await db().from("le_lessons").insert(s.lessons.map((l, i) => ({ course_id: c.id, sort: i + 1, title: l[0], body: l[1], minutes: mins[i] })))).error;
    const e2 = (await db().from("le_questions").insert(s.quiz.map((q, i) => { const p = place(q[1], s.slug + i); return { course_id: c.id, sort: i + 1, prompt: q[0], options: p.options, correct: p.correct }; }))).error;
    if (e1 || e2) { await db().from("le_courses").delete().eq("id", c.id); errs.push(`${s.slug}: ${(e1 || e2)!.message.slice(0, 80)}`); continue; }
    added++;
  }
  return { added, skipped, errs, total: STARTER.length };
}
