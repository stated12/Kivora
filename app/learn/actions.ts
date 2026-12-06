"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, myOrgs } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean, cleanLong, num, list, slugify, randomSuffix } from "@/lib/format";
import { httpsUrl, slugOf, canonical, myProvider, learnerName, lAudit } from "@/lib/learn";
import { uploadAdImage } from "@/lib/ads";
import { notify, notifyOrg } from "@/lib/notify";
const go = (path: string, msg: string, ok = false): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${ok ? "ok" : "e"}=${encodeURIComponent(msg)}`);
const uuid = (s: string) => /^[0-9a-f-]{36}$/.test(s);
async function tryIssue(uid: string, courseId: string, slug: string) {
  const { data } = await db().rpc("le_try_issue", { p_user: uid, p_course: courseId });
  if (data?.ok && !data.replay) { await notify(uid, { title: "Your certificate is ready", body: "You completed the course. Choose whether to show it on your profile.", href: "/learn/me", email: true }); return true; } return !!data?.ok;
}
// ---------- learner ----------
export async function enrolCourse(fd: FormData) {
  const id = clean(fd.get("id"), 40); const me = await requireUser("/learn"); if (!uuid(id)) go("/learn/courses", "Course not found.");
  const { data: c } = await db().from("le_courses").select("id,slug,hosting,status").eq("id", id).maybeSingle(); if (!c || c.status !== "active") go("/learn/courses", "That course is not available.");
  await db().from("le_enrolments").upsert({ user_id: me.id, course_id: id, status: c.hosting === "kivora" ? "enrolled" : "interested" }, { onConflict: "user_id,course_id", ignoreDuplicates: true });
  if (c.hosting === "kivora") redirect(`/learn/study/${c.slug}`); go(`/learn/courses/${c.slug}`, "Added to My learning. Open the official page to enrol there.", true);
}
export async function toggleBookmark(fd: FormData) {
  const me = await requireUser("/learn"); const id = clean(fd.get("id"), 40), slug = clean(fd.get("slug"), 80); if (!uuid(id)) go("/learn/courses", "Course not found.");
  const { data } = await db().from("le_bookmarks").select("course_id").eq("user_id", me.id).eq("course_id", id).maybeSingle();
  if (data) await db().from("le_bookmarks").delete().eq("user_id", me.id).eq("course_id", id); else await db().from("le_bookmarks").insert({ user_id: me.id, course_id: id });
  redirect(`/learn/courses/${slug}`);
}
export async function setProgress(fd: FormData) {
  const me = await requireUser("/learn/me"); const id = clean(fd.get("id"), 40), st = clean(fd.get("status"), 20), note = clean(fd.get("note"), 300) || null; if (!uuid(id) || !["enrolled", "in_progress", "self_completed"].includes(st)) go("/learn/me", "Choose a valid status.");
  await db().from("le_enrolments").update({ status: st, note, updated_at: new Date().toISOString() }).eq("user_id", me.id).eq("course_id", id).neq("status", "credential_issued"); go("/learn/me", "Saved. This is self-reported until you add a credential with proof.", true);
}
export async function markLesson(fd: FormData) {
  const me = await requireUser("/learn"); const cid = clean(fd.get("course"), 40), lid = clean(fd.get("lesson"), 40), slug = clean(fd.get("slug"), 80); if (!uuid(cid) || !uuid(lid)) go("/learn/courses", "Not found.");
  const { data: en } = await db().from("le_enrolments").select("id").eq("user_id", me.id).eq("course_id", cid).maybeSingle(); if (!en) go(`/learn/courses/${slug}`, "Enrol first.");
  const { data: l } = await db().from("le_lessons").select("id").eq("id", lid).eq("course_id", cid).maybeSingle(); if (!l) go(`/learn/study/${slug}`, "Lesson not found.");
  await db().from("le_progress").upsert({ user_id: me.id, lesson_id: lid }, { onConflict: "user_id,lesson_id", ignoreDuplicates: true }); await db().from("le_enrolments").update({ status: "in_progress", updated_at: new Date().toISOString() }).eq("user_id", me.id).eq("course_id", cid).eq("status", "enrolled");
  const issued = await tryIssue(me.id, cid, slug); go(`/learn/study/${slug}`, issued ? "Course complete. Your certificate is in My learning." : "Lesson marked done.", true);
}
export async function submitQuiz(fd: FormData) {
  const me = await requireUser("/learn"); const cid = clean(fd.get("course"), 40), slug = clean(fd.get("slug"), 80); if (!uuid(cid)) go("/learn/courses", "Not found.");
  const { data: en } = await db().from("le_enrolments").select("id").eq("user_id", me.id).eq("course_id", cid).maybeSingle(); if (!en) go(`/learn/courses/${slug}`, "Enrol first.");
  const { data: lsn } = await db().from("le_lessons").select("id").eq("course_id", cid); const { data: dn } = await db().from("le_progress").select("lesson_id").eq("user_id", me.id).in("lesson_id", (lsn || []).map((x: any) => x.id)); if ((lsn || []).length && (dn || []).length < (lsn || []).length) go(`/learn/study/${slug}`, "Mark every lesson as done to unlock the quiz.");
  const { data: qs } = await db().from("le_questions").select("id").eq("course_id", cid).order("sort").order("id"); const answers = (qs || []).map((_: any, i: number) => { const v = num(fd.get(`a${i}`)); return v == null ? -1 : Math.round(v); });
  const { data } = await db().rpc("le_grade", { p_user: me.id, p_course: cid, p_answers: answers }); if (!data?.ok) go(`/learn/study/${slug}`, data?.error === "too_many" ? "Too many attempts this hour. Try again later." : "Could not grade the quiz.");
  const issued = data.passed ? await tryIssue(me.id, cid, slug) : false;
  go(data.passed ? `/learn/study/${slug}` : `/learn/quiz/${slug}`, data.passed ? `Quiz passed with ${data.score}%.${issued ? " Your certificate is in My learning." : " Finish the remaining lessons to receive your certificate."}` : `You scored ${data.score}%. Review the lessons and try again.`, !!data.passed);
}
export async function saveLearnerProfile(fd: FormData) {
  const me = await requireUser("/learn/me/profile"); const back = (m: string, ok = false): never => go("/learn/me/profile", m, ok);
  const f = { headline: clean(fd.get("headline"), 100) || null, about: cleanLong(fd.get("about"), 1200) || null, goal_role: clean(fd.get("goal_role"), 80) || null, city: clean(fd.get("city"), 60) || null, work_mode: ["onsite", "remote", "hybrid"].includes(clean(fd.get("work_mode"), 10)) ? clean(fd.get("work_mode"), 10) : null,
    open_to_work: fd.get("open_to_work") === "on", show_name: fd.get("show_name") === "on", show_skills: fd.get("show_skills") === "on", show_credentials: fd.get("show_credentials") === "on", show_contact: fd.get("show_contact") === "on", public: fd.get("public") === "on", updated_at: new Date().toISOString() };
  const { data: cur } = await db().from("le_profiles").select("slug").eq("user_id", me.id).maybeSingle(); const slug = cur?.slug || `${slugify(me.full_name || "learner") || "learner"}-${randomSuffix()}`;
  const { error } = await db().from("le_profiles").upsert({ user_id: me.id, slug, ...f }, { onConflict: "user_id" }); if (error) back("Could not save.");
  const skills = list(fd.get("skills"), 30); const { data: have } = await db().from("le_user_skills").select("skill,evidence").eq("user_id", me.id);
  const drop = (have || []).filter((h: any) => h.evidence === "declared" && !skills.some((s) => s.toLowerCase() === h.skill.toLowerCase())).map((h: any) => h.skill); if (drop.length) await db().from("le_user_skills").delete().eq("user_id", me.id).eq("evidence", "declared").in("skill", drop);
  const known = new Set((have || []).map((h: any) => h.skill.toLowerCase())); const add = skills.filter((s) => !known.has(s.toLowerCase())).map((s) => ({ user_id: me.id, skill: s, evidence: "declared" })); if (add.length) await db().from("le_user_skills").insert(add);
  back("Profile saved.", true);
}
export async function addCredential(fd: FormData) {
  const me = await requireUser("/learn/me/credential"); const back = (m: string): never => go("/learn/me/credential", m); if (!(await allow("le_cred", 10, 86400, me.id))) back("Too many submissions today.");
  const title = clean(fd.get("title"), 140), issuer = clean(fd.get("issuer"), 100), type = clean(fd.get("type"), 30), vurl = clean(fd.get("verify_url"), 300), eurl = clean(fd.get("evidence_url"), 300), on = clean(fd.get("issued_on"), 10), exp = clean(fd.get("expires_on"), 10);
  if (title.length < 3 || issuer.length < 2) back("Enter the credential name and the organisation that issued it."); if (!["participation", "completion", "assessed", "provider_credential", "academic_credit", "regulated"].includes(type)) back("Choose the credential type.");
  const v = vurl ? httpsUrl(vurl) : null, e = eurl ? httpsUrl(eurl) : null; if ((vurl && !v) || (eurl && !e)) back("Links must start with https://."); if (!v && !e) back("Add the issuer's verification link or a link to your proof, so it can be checked.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) back("Enter the issue date."); const cid = clean(fd.get("course_id"), 40);
  await db().from("le_credentials").insert({ user_id: me.id, course_id: uuid(cid) ? cid : null, title, learner_name: await learnerName(me.id), issuer_name: issuer, issuer_type: "external", credential_type: type, verify_url: v, evidence_url: e, issued_on: on, expires_on: /^\d{4}-\d{2}-\d{2}$/.test(exp) ? exp : null, skills: list(fd.get("skills"), 15), review_status: "submitted", verification: "self_reported" });
  go("/learn/me", "Saved as self-reported. A Kivora reviewer will check your proof; it is shown as verified only after that.", true);
}
export async function setCredPublic(fd: FormData) {
  const me = await requireUser("/learn/me"); const id = clean(fd.get("id"), 40); if (!uuid(id)) go("/learn/me", "Not found.");
  await db().from("le_credentials").update({ public: fd.get("on") === "1", updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", me.id); revalidatePath("/learn/me"); go("/learn/me", fd.get("on") === "1" ? "Credential is now public on its verification page." : "Credential is now private.", true);
}
export async function submitReview(fd: FormData) {
  const me = await requireUser("/learn"); const id = clean(fd.get("id"), 40), slug = clean(fd.get("slug"), 80), r = Math.round(num(fd.get("rating")) || 0); if (!uuid(id) || r < 1 || r > 5) go(`/learn/courses/${slug}`, "Choose a rating from 1 to 5.");
  const { data: en } = await db().from("le_enrolments").select("id").eq("user_id", me.id).eq("course_id", id).maybeSingle(); if (!en) go(`/learn/courses/${slug}`, "Only learners who tracked or enrolled in this course can review it.");
  await db().from("le_reviews").upsert({ course_id: id, user_id: me.id, rating: r, body: clean(fd.get("body"), 600) || null, status: "pending" }, { onConflict: "course_id,user_id" }); go(`/learn/courses/${slug}`, "Thanks. Your review appears after a moderator checks it.", true);
}
// ---------- provider ----------
export async function applyProvider(fd: FormData) {
  const me = await requireUser("/learn/provider"); const name = clean(fd.get("name"), 100), kind = clean(fd.get("kind"), 20), site = clean(fd.get("website"), 200); if (name.length < 2) go("/learn/provider", "Enter your organisation or trainer name."); if (site && !httpsUrl(site)) go("/learn/provider", "Website must start with https://.");
  if (await myProvider(me.id)) go("/learn/provider", "You already applied."); await db().from("le_providers").insert({ user_id: me.id, name, kind, city: clean(fd.get("city"), 60) || null, website: site ? httpsUrl(site) : null, description: cleanLong(fd.get("description"), 800) || null });
  go("/learn/provider", "Submitted. Kivora reviews every provider before courses go public.", true);
}
async function ownCourse(uid: string, id: string) { const p = await myProvider(uid); if (!p || p.status !== "approved" || !uuid(id)) return null; const { data } = await db().from("le_courses").select("*").eq("id", id).eq("provider_id", p.id).maybeSingle(); return data ? { p, c: data } : null; }
export async function saveCourse(fd: FormData) {
  const me = await requireUser("/learn/provider"); const p = await myProvider(me.id); if (!p || p.status !== "approved") go("/learn/provider", "Your provider profile must be approved first."); const id = clean(fd.get("id"), 40);
  const title = clean(fd.get("title"), 140), summary = clean(fd.get("summary"), 400); if (title.length < 5 || summary.length < 30) go(id ? `/learn/provider/${id}` : "/learn/provider/new", "Add a title and a summary of at least 30 characters.");
  const f = { title, summary, category_slug: clean(fd.get("category_slug"), 40) || null, language: clean(fd.get("language"), 30) || "English", mode: ["online", "offline", "hybrid"].includes(clean(fd.get("mode"), 10)) ? clean(fd.get("mode"), 10) : "online", level: ["beginner", "intermediate", "advanced", "all"].includes(clean(fd.get("level"), 15)) ? clean(fd.get("level"), 15) : "all", duration_text: clean(fd.get("duration_text"), 40) || null, location: clean(fd.get("location"), 80) || null, outcomes: list(fd.get("outcomes"), 12).map((s) => s.slice(0, 120)), eligibility: clean(fd.get("eligibility"), 200) || null, skills: list(fd.get("skills"), 15), pass_score: Math.min(100, Math.max(40, Math.round(num(fd.get("pass_score")) || 60))), updated_at: new Date().toISOString() };
  if (id) { const o = await ownCourse(me.id, id); if (!o) go("/learn/provider", "Not found."); await db().from("le_courses").update(f).eq("id", id); await lAudit(me.id, "course_edited", id); go(`/learn/provider/${id}`, "Saved.", true); }
  const { data: n } = await db().from("le_courses").insert({ ...f, slug: `${slugOf(title)}-${randomSuffix()}`, provider_id: p.id, provider_name: p.name, source_key: "provider", hosting: "kivora", fee_type: "free", fee_note: "Free on Kivora", cert_type: "free", cert_note: `Completion certificate issued by ${p.name} through Kivora after all lessons${""} and the quiz (if any) are done. Not a government or accredited qualification.`, status: "pending", created_by: me.id }).select("id").single();
  go(`/learn/provider/${n?.id}`, "Course created. Add lessons, then it goes to Kivora for approval.", true);
}
export async function addLesson(fd: FormData) {
  const me = await requireUser("/learn/provider"); const id = clean(fd.get("id"), 40); const o = await ownCourse(me.id, id); if (!o) go("/learn/provider", "Not found."); const t = clean(fd.get("title"), 120), url = clean(fd.get("link_url"), 300); if (t.length < 2) go(`/learn/provider/${id}`, "Give the lesson a title.");
  if (url && !httpsUrl(url)) go(`/learn/provider/${id}`, "Link must start with https://."); const { count } = await db().from("le_lessons").select("id", { count: "exact", head: true }).eq("course_id", id);
  await db().from("le_lessons").insert({ course_id: id, sort: (count || 0) + 1, title: t, body: cleanLong(fd.get("body"), 6000) || null, link_url: url ? httpsUrl(url) : null, minutes: Math.round(num(fd.get("minutes")) || 0) || null }); go(`/learn/provider/${id}`, "Lesson added.", true);
}
export async function deleteLesson(fd: FormData) { const me = await requireUser("/learn/provider"); const id = clean(fd.get("id"), 40); const o = await ownCourse(me.id, id); if (!o) go("/learn/provider", "Not found."); await db().from("le_lessons").delete().eq("id", clean(fd.get("lesson"), 40)).eq("course_id", id); go(`/learn/provider/${id}`, "Lesson removed.", true); }
export async function addQuestion(fd: FormData) {
  const me = await requireUser("/learn/provider"); const id = clean(fd.get("id"), 40); const o = await ownCourse(me.id, id); if (!o) go("/learn/provider", "Not found."); const prompt = clean(fd.get("prompt"), 300), opts = [1, 2, 3, 4].map((i) => clean(fd.get(`o${i}`), 120)).filter(Boolean), c = Math.round(num(fd.get("correct")) || 0) - 1;
  if (prompt.length < 5 || opts.length < 2 || c < 0 || c >= opts.length) go(`/learn/provider/${id}`, "Write the question, at least two options, and choose the correct one."); const { count } = await db().from("le_questions").select("id", { count: "exact", head: true }).eq("course_id", id);
  await db().from("le_questions").insert({ course_id: id, sort: (count || 0) + 1, prompt, options: opts, correct: c }); go(`/learn/provider/${id}`, "Question added.", true);
}
export async function deleteQuestion(fd: FormData) { const me = await requireUser("/learn/provider"); const id = clean(fd.get("id"), 40); const o = await ownCourse(me.id, id); if (!o) go("/learn/provider", "Not found."); await db().from("le_questions").delete().eq("id", clean(fd.get("q"), 40)).eq("course_id", id); go(`/learn/provider/${id}`, "Question removed.", true); }
export async function revokeCredential(fd: FormData) {
  const me = await requireUser("/learn/provider"); const id = clean(fd.get("id"), 40), why = clean(fd.get("reason"), 300), cid = clean(fd.get("cred"), 40); const o = await ownCourse(me.id, id); if (!o) go("/learn/provider", "Not found."); if (why.length < 5) go(`/learn/provider/${id}`, "Give a reason.");
  const { data } = await db().from("le_credentials").update({ status: "revoked", revoke_reason: why, public: false, updated_at: new Date().toISOString() }).eq("id", cid).eq("course_id", id).eq("issuer_type", "provider").select("user_id"); if (data?.[0]) { await lAudit(me.id, "credential_revoked", cid, { why }); await notify(data[0].user_id, { title: "A certificate was revoked", body: why, href: "/learn/me" }); } go(`/learn/provider/${id}`, data?.length ? "Revoked." : "Not found.", !!data?.length);
}
// ---------- mentors ----------
export async function applyMentor(fd: FormData) {
  const me = await requireUser("/learn/mentors/apply"); const name = clean(fd.get("name"), 80), head = clean(fd.get("headline"), 120); if (name.length < 2 || head.length < 10) go("/learn/mentors/apply", "Add your name and a headline of at least 10 characters.");
  const { error } = await db().from("le_mentors").insert({ user_id: me.id, name, headline: head, background: cleanLong(fd.get("background"), 1200) || null, topics: list(fd.get("topics"), 8), mode: ["online", "offline", "both"].includes(clean(fd.get("mode"), 8)) ? clean(fd.get("mode"), 8) : "online", city: clean(fd.get("city"), 60) || null, availability: clean(fd.get("availability"), 200) || null, credentials_note: cleanLong(fd.get("credentials_note"), 600) || null });
  go("/learn/mentors/apply", error ? "You already applied." : "Submitted. Kivora reviews every mentor, and checks credentials before showing a Verified mark.", !error);
}
export async function requestSession(fd: FormData) {
  const me = await requireUser("/learn/mentors"); const id = clean(fd.get("id"), 40), topic = clean(fd.get("topic"), 200); if (!uuid(id) || topic.length < 5) go(`/learn/mentors/${id}`, "Tell the mentor what you want to discuss."); if (!(await allow("le_sess", 5, 86400, me.id))) go(`/learn/mentors/${id}`, "Too many requests today.");
  const { data: m } = await db().from("le_mentors").select("id,user_id,name").eq("id", id).eq("status", "approved").maybeSingle(); if (!m) go("/learn/mentors", "Mentor not found."); if (m.user_id === me.id) go(`/learn/mentors/${id}`, "You cannot book yourself.");
  await db().from("le_sessions").insert({ mentor_id: id, learner_id: me.id, topic, preferred: clean(fd.get("preferred"), 150) || null }); await notify(m.user_id, { title: "New mentoring request", body: topic, href: "/learn/mentors/mine", email: true }); go(`/learn/mentors/${id}`, "Request sent. The mentor will confirm a time. Sessions are free.", true);
}
export async function respondSession(fd: FormData) {
  const me = await requireUser("/learn/mentors/mine"); const id = clean(fd.get("id"), 40), to = clean(fd.get("to"), 12); if (!["confirmed", "declined", "completed"].includes(to)) go("/learn/mentors/mine", "Invalid.");
  const { data: m } = await db().from("le_mentors").select("id").eq("user_id", me.id).maybeSingle(); if (!m) go("/learn/mentors/apply", "Apply as a mentor first."); const when = clean(fd.get("when_at"), 25); const f: any = { status: to }; if (to === "confirmed") { if (!when) go("/learn/mentors/mine", "Choose the date and time."); f.when_at = new Date(when + "+05:30").toISOString(); f.link_or_place = clean(fd.get("link_or_place"), 200) || null; }
  const { data } = await db().from("le_sessions").update(f).eq("id", id).eq("mentor_id", m.id).select("learner_id"); if (data?.[0]) await notify(data[0].learner_id, { title: `Mentoring session ${to}`, body: f.link_or_place || undefined, href: "/learn/me", email: true }); go("/learn/mentors/mine", "Updated.", true);
}
// ---------- freelance ----------
export async function postProject(fd: FormData) {
  const me = await requireUser("/learn/projects/new"); const t = clean(fd.get("title"), 120), d = cleanLong(fd.get("description"), 3000); if (t.length < 8 || d.length < 40) go("/learn/projects/new", "Add a clear title and a description of at least 40 characters."); if (!(await allow("le_proj", 5, 86400, me.id))) go("/learn/projects/new", "Too many projects today.");
  const b = num(fd.get("budget")); await db().from("le_projects").insert({ client_id: me.id, title: t, category: clean(fd.get("category"), 40) || "Other", description: d, skills: list(fd.get("skills"), 10), budget_paise: b != null && b >= 0 ? Math.round(b * 100) : null, deadline: /^\d{4}-\d{2}-\d{2}$/.test(clean(fd.get("deadline"), 10)) ? clean(fd.get("deadline"), 10) : null }); go("/learn/projects/mine", "Submitted for review. It goes live after Kivora approves it. Payments are agreed and made directly between you and the freelancer; Kivora does not hold money.", true);
}
export async function sendProposal(fd: FormData) {
  const me = await requireUser("/learn/projects"); const id = clean(fd.get("id"), 40), cover = cleanLong(fd.get("cover"), 1500); if (cover.length < 30) go(`/learn/projects/${id}`, "Write a proposal of at least 30 characters."); const { data: p } = await db().from("le_projects").select("id,client_id,title,status").eq("id", id).maybeSingle(); if (!p || p.status !== "open") go("/learn/projects", "That project is not open."); if (p.client_id === me.id) go(`/learn/projects/${id}`, "You cannot bid on your own project.");
  const price = num(fd.get("price")); const { error } = await db().from("le_proposals").insert({ project_id: id, freelancer_id: me.id, cover, price_paise: price != null && price >= 0 ? Math.round(price * 100) : null, days: Math.round(num(fd.get("days")) || 0) || null }); if (!error) await notify(p.client_id, { title: "New proposal on your project", body: p.title, href: `/learn/projects/${id}`, email: true }); go(`/learn/projects/${id}`, error ? "You already sent a proposal." : "Proposal sent.", !error);
}
export async function acceptProposal(fd: FormData) {
  const me = await requireUser("/learn/projects/mine"); const id = clean(fd.get("id"), 40), pid = clean(fd.get("proposal"), 40); const { data: p } = await db().from("le_projects").select("id,status").eq("id", id).eq("client_id", me.id).maybeSingle(); if (!p || p.status !== "open") go("/learn/projects/mine", "Not available.");
  const { data: pr } = await db().from("le_proposals").select("freelancer_id").eq("id", pid).eq("project_id", id).maybeSingle(); if (!pr) go(`/learn/projects/${id}`, "Proposal not found.");
  await db().from("le_projects").update({ status: "assigned", assigned_to: pr.freelancer_id }).eq("id", id); await db().from("le_proposals").update({ status: "accepted" }).eq("id", pid); await db().from("le_proposals").update({ status: "declined" }).eq("project_id", id).neq("id", pid).eq("status", "sent"); await notify(pr.freelancer_id, { title: "Your proposal was accepted", href: `/learn/projects/${id}`, email: true }); go(`/learn/projects/${id}`, "Freelancer assigned.", true);
}
export async function addMilestone(fd: FormData) { const me = await requireUser("/learn/projects/mine"); const id = clean(fd.get("id"), 40); const { data: p } = await db().from("le_projects").select("id").eq("id", id).eq("client_id", me.id).maybeSingle(); const t = clean(fd.get("title"), 120); if (!p || t.length < 3) go(`/learn/projects/${id}`, "Add a milestone title."); const { count } = await db().from("le_milestones").select("id", { count: "exact", head: true }).eq("project_id", id); await db().from("le_milestones").insert({ project_id: id, sort: (count || 0) + 1, title: t, due: /^\d{4}-\d{2}-\d{2}$/.test(clean(fd.get("due"), 10)) ? clean(fd.get("due"), 10) : null }); go(`/learn/projects/${id}`, "Milestone added.", true); }
export async function submitMilestone(fd: FormData) { const me = await requireUser("/learn/projects"); const id = clean(fd.get("id"), 40), m = clean(fd.get("m"), 40); const { data: p } = await db().from("le_projects").select("client_id,assigned_to").eq("id", id).maybeSingle(); if (!p || p.assigned_to !== me.id) go(`/learn/projects/${id}`, "Not allowed."); const d = cleanLong(fd.get("deliverable"), 1500); if (d.length < 5) go(`/learn/projects/${id}`, "Describe or link your deliverable."); await db().from("le_milestones").update({ status: "submitted", deliverable: d }).eq("id", m).eq("project_id", id); await notify(p.client_id, { title: "A milestone was submitted", href: `/learn/projects/${id}` }); go(`/learn/projects/${id}`, "Submitted for the client to confirm.", true); }
export async function acceptMilestone(fd: FormData) { const me = await requireUser("/learn/projects/mine"); const id = clean(fd.get("id"), 40), m = clean(fd.get("m"), 40); const { data: p } = await db().from("le_projects").select("assigned_to").eq("id", id).eq("client_id", me.id).maybeSingle(); if (!p) go("/learn/projects/mine", "Not allowed."); await db().from("le_milestones").update({ status: "accepted" }).eq("id", m).eq("project_id", id); const { count } = await db().from("le_milestones").select("id", { count: "exact", head: true }).eq("project_id", id).neq("status", "accepted"); if (count === 0) { await db().from("le_projects").update({ status: "completed" }).eq("id", id); if (p.assigned_to) await notify(p.assigned_to, { title: "Project marked complete", href: `/learn/projects/${id}` }); } go(`/learn/projects/${id}`, "Milestone confirmed.", true); }
// ---------- employers ----------
export async function inviteTalent(fd: FormData) {
  const me = await requireUser("/org/talent"); const orgs = await myOrgs(me.id); if (!orgs.length) go("/org/talent", "Only employers can invite candidates."); const to = clean(fd.get("to"), 40), msg = clean(fd.get("message"), 400); if (!uuid(to) || msg.length < 10) go("/org/talent", "Write a short message of at least 10 characters.");
  const { data: pr } = await db().from("le_profiles").select("user_id").eq("user_id", to).eq("open_to_work", true).maybeSingle(); if (!pr) go("/org/talent", "That person is not open to opportunities."); if (!(await allow("le_inv", 20, 86400, me.id))) go("/org/talent", "Daily invitation limit reached.");
  const jid = clean(fd.get("job"), 40); await db().from("le_invites").insert({ org_id: orgs[0].id, from_user: me.id, to_user: to, job_id: uuid(jid) ? jid : null, message: msg }); await notify(to, { title: `${orgs[0].name} invited you to apply`, body: msg, href: "/learn/me", email: true }); go("/org/talent", "Invitation sent. Their contact details stay private unless they choose to share them.", true);
}
export async function respondInvite(fd: FormData) { const me = await requireUser("/learn/me"); await db().from("le_invites").update({ status: clean(fd.get("to"), 10) === "declined" ? "declined" : "seen" }).eq("id", clean(fd.get("id"), 40)).eq("to_user", me.id); go("/learn/me", "Updated.", true); }

export async function setCertName(fd: FormData) {
  const me = await requireUser("/learn/me"); const code = clean(fd.get("code"), 20).toUpperCase(), name = clean(fd.get("name"), 80).replace(/\s+/g, " "); const back = (m: string, ok = false): never => go(`/learn/certificate/${code}`, m, ok);
  if (name.length < 2 || /@|https?:/i.test(name)) back("Enter your full name, for example Asha Patel.");
  const { data: c } = await db().from("le_credentials").select("id,learner_name,user_id").eq("code", code).maybeSingle(); if (!c || c.user_id !== me.id) go("/learn/me", "Not found.");
  await db().from("le_credentials").update({ learner_name: name, updated_at: new Date().toISOString() }).eq("id", c!.id).eq("user_id", me.id);
  await db().from("profiles").update({ full_name: name }).eq("id", me.id).or("full_name.is.null,full_name.eq.");
  await lAudit(me.id, "cert_name_set", c!.id, { from: c!.learner_name, to: name }); back("Name saved on your certificate.", true);
}
