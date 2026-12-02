"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, myCandidate } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean, cleanLong } from "@/lib/format";
import { isLive } from "@/lib/jobs";
import { matchJobCandidate, MATCH_VERSION } from "@/lib/match";
import { notifyOrg } from "@/lib/notify";
export async function applyToJob(fd: FormData) {
  const slug = clean(fd.get("slug"), 120); const to = (m: string) => redirect(`/jobs/${slug}?e=${encodeURIComponent(m)}#apply`);
  const p = await requireUser(`/jobs/${slug}`);
  if (!(await allow("apply", 30, 3600, p.id))) to("Too many applications in a short time. Please wait a little.");
  const { data: job } = await db().from("jobs").select("*, cat:kv_categories(regulated)").eq("slug", slug).maybeSingle();
  if (!job || !isLive(job)) to("This job is no longer open.");
  if (job.apply_mode === "external") to("Apply for this job on the employer's own site using the button on the job page.");
  const { data: mem } = await db().from("org_members").select("user_id").eq("org_id", job.org_id).eq("user_id", p.id).maybeSingle();
  if (mem) to("You cannot apply to your own organisation's job.");
  const cand = await myCandidate(p.id);
  if (!cand || !(cand.current_city || cand.lat)) redirect(`/candidate/profile?need=1&next=${encodeURIComponent("/jobs/" + slug)}`);
  const { data: qs } = await db().from("job_questions").select("*").eq("job_id", job.id).order("sort");
  const answers: { question_id: string; answer: string }[] = [];
  for (const q of qs || []) { const a = clean(fd.get("q_" + q.id), 500); if (q.required && !a) to(`Please answer: ${q.question}`); if (a) answers.push({ question_id: q.id, answer: a }); }
  if (fd.get("consent") !== "on") to("Please tick the box to share your profile with this employer.");
  const m = matchJobCandidate(job, cand, job.cat);
  const { data: app, error } = await db().from("applications").insert({ job_id: job.id, candidate_id: p.id, cover_note: cleanLong(fd.get("cover"), 1500) || null, match_score: m.score, match_detail: m, match_version: MATCH_VERSION }).select("id").single();
  if (error) to(/duplicate|unique/i.test(error.message) ? "You have already applied to this job." : "Could not submit the application. Please try again.");
  if (answers.length) await db().from("application_answers").insert(answers.map((a) => ({ application_id: app.id, ...a })));
  await db().from("application_events").insert({ application_id: app.id, actor_id: p.id, actor_role: "candidate", from_status: null, to_status: "applied" });
  await db().from("consents").insert({ user_id: p.id, kind: "share_profile_with_employer", granted: true, meta: { job_id: job.id, application_id: app.id } });
  await notifyOrg(job.org_id, { title: `New application: ${job.title}`, body: `${p.full_name || "A candidate"} applied.`, href: `/org/jobs/${job.id}` });
  redirect("/candidate/applications?applied=1");
}
export async function toggleSave(fd: FormData) {
  const slug = clean(fd.get("slug"), 120), jobId = clean(fd.get("job"), 40); const p = await requireUser(`/jobs/${slug}`);
  const { data: ex } = await db().from("saved_jobs").select("job_id").eq("user_id", p.id).eq("job_id", jobId).maybeSingle();
  if (ex) await db().from("saved_jobs").delete().eq("user_id", p.id).eq("job_id", jobId); else await db().from("saved_jobs").insert({ user_id: p.id, job_id: jobId });
  revalidatePath(`/jobs/${slug}`); redirect(`/jobs/${slug}?ok=${ex ? "Removed from saved jobs." : "Saved."}`);
}
export async function reportJob(fd: FormData) {
  const slug = clean(fd.get("slug"), 120), jobId = clean(fd.get("job"), 40); const p = await requireUser(`/jobs/${slug}`);
  if (!(await allow("report", 10, 3600, p.id))) redirect(`/jobs/${slug}?e=${encodeURIComponent("Too many reports. Please wait.")}`);
  const reason = clean(fd.get("reason"), 60); if (!reason) redirect(`/jobs/${slug}?e=${encodeURIComponent("Choose a reason.")}`);
  await db().from("job_reports").insert({ job_id: jobId, reporter_id: p.id, reason, detail: cleanLong(fd.get("detail"), 600) || null });
  redirect(`/jobs/${slug}?ok=${encodeURIComponent("Thank you. Our team will review this job.")}`);
}
