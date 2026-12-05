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
  const errs: string[] = [];
  const { data: ex } = await db().from("le_courses").select("slug").in("slug", STARTER.map((s) => s.slug)); const have = new Set((ex || []).map((r: any) => r.slug));
  const todo = STARTER.filter((s) => !have.has(s.slug)); const skipped = STARTER.length - todo.length; if (!todo.length) return { added: 0, skipped, errs, total: STARTER.length };
  const mins = (s: (typeof STARTER)[number]) => s.lessons.map((l) => Math.max(3, Math.ceil(words(l[1]) / 130)));
  const now = new Date().toISOString();
  const { data: made, error } = await db().from("le_courses").insert(todo.map((s) => ({ slug: s.slug, provider_name: "Kivora Learn", title: s.title, summary: s.summary, category_slug: s.cat, language: "English", mode: "online", level: s.level, duration_text: `About ${mins(s).reduce((a, b) => a + b, 0) + 5} minutes`, fee_type: "free", fee_note: "Free on Kivora", cert_type: "free", cert_note: "Kivora completion certificate with a public verification code. It is not a government or university qualification.", hosting: "kivora", outcomes: s.outcomes, skills: s.skills, status: "active", last_verified_at: now, pass_score: 60 }))).select("id,slug");
  if (error || !made) return { added: 0, skipped, errs: [error?.message?.slice(0, 120) || "Could not add courses"], total: STARTER.length };
  const id = new Map(made.map((m: any) => [m.slug, m.id])); const lessons: any[] = [], qs: any[] = [];
  for (const s of todo) { const m = mins(s); s.lessons.forEach((l, i) => lessons.push({ course_id: id.get(s.slug), sort: i + 1, title: l[0], body: l[1], minutes: m[i] })); s.quiz.forEach((q, i) => { const p = place(q[1], s.slug + i); qs.push({ course_id: id.get(s.slug), sort: i + 1, prompt: q[0], options: p.options, correct: p.correct }); }); }
  const e1 = (await db().from("le_lessons").insert(lessons)).error, e2 = e1 ? null : (await db().from("le_questions").insert(qs)).error;
  if (e1 || e2) { await db().from("le_courses").delete().in("id", made.map((m: any) => m.id)); return { added: 0, skipped, errs: [(e1 || e2)!.message.slice(0, 120)], total: STARTER.length }; }
  return { added: made.length, skipped, errs, total: STARTER.length };
}
/** Loads the starter courses once, the first time the Learn pages are opened with no courses at all. A flag stops it ever running again, so courses an admin removes stay removed. */
export async function ensureStarterCourses() {
  try {
    const { data: f } = await db().from("settings").select("value").eq("key", "learn_starter_loaded").maybeSingle(); if (f) return;
    const { count } = await db().from("le_courses").select("id", { count: "exact", head: true }).eq("hosting", "kivora"); if ((count || 0) > 0) { await db().from("settings").upsert({ key: "learn_starter_loaded", value: { at: new Date().toISOString(), by: "existing" } }); return; }
    const r = await seedStarterCourses(); if (!r.errs.length) await db().from("settings").upsert({ key: "learn_starter_loaded", value: { at: new Date().toISOString(), added: r.added } });
  } catch { /* the admin button still works */ }
}
