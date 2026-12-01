"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { clean, num } from "@/lib/format";
import { notifyOrg, audit } from "@/lib/notify";
const bounce = (path: string, msg: string, ok = false): never => redirect(`${path}?${ok ? "ok" : "e"}=${encodeURIComponent(msg)}`);
export async function verifyOrg(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 10), note = clean(fd.get("note"), 300) || null;
  if (act === "reject" && !note) bounce("/admin/orgs", "Give a reason when rejecting.");
  const patch = act === "verify" ? { verification_status: "verified", verified_at: new Date().toISOString(), verification_note: note } : { verification_status: "rejected", verification_note: note };
  const { error } = await db().from("organisations").update(patch).eq("id", id); if (error) bounce("/admin/orgs", "Could not update.");
  await audit(a.id, act === "verify" ? "org_verified" : "org_rejected", id, { note });
  await notifyOrg(id, { title: act === "verify" ? "Your organisation is verified" : "Verification not approved", body: note || undefined, href: "/org/settings" });
  revalidatePath("/admin/orgs"); bounce("/admin/orgs", act === "verify" ? "Verified." : "Rejected.", true);
}
export async function adjustTrial(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40); const reason = clean(fd.get("reason"), 300);
  if (!reason) bounce("/admin/orgs", "A reason is required for any trial adjustment.");
  const { error } = await db().rpc("adjust_trial", { p_admin: a.id, p_org: id, p_add_posts: Math.round(num(fd.get("posts")) || 0), p_add_days: Math.round(num(fd.get("days")) || 0), p_reason: reason });
  if (error) { console.error("[adjust]", error.message); bounce("/admin/orgs", "Could not adjust."); }
  bounce("/admin/orgs", "Trial adjusted and logged.", true);
}
export async function adminJob(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 12), note = clean(fd.get("note"), 300) || null;
  const { data: j } = await db().from("jobs").select("org_id,title").eq("id", id).maybeSingle(); if (!j) bounce("/admin/jobs", "Job not found.");
  if (act === "approve") { const { data, error } = await db().rpc("publish_job", { p_job: id, p_user: a.id, p_admin: true }); if (error || !data?.ok) bounce("/admin/jobs", `Could not publish: ${data?.error || "error"}`); await notifyOrg(j.org_id, { title: `Approved and live: ${j.title}`, href: `/org/jobs/${id}` }); }
  else if (act === "reject" || act === "close") { await db().from("jobs").update({ status: act === "reject" ? "rejected" : "closed", updated_at: new Date().toISOString() }).eq("id", id); await notifyOrg(j.org_id, { title: `${act === "reject" ? "Job rejected" : "Job closed by moderation"}: ${j.title}`, body: note || undefined, href: `/org/jobs/${id}` }); }
  await audit(a.id, `job_${act}`, id, { note }); revalidatePath("/jobs"); bounce("/admin/jobs", "Done.", true);
}
export async function resolveReport(fd: FormData) { const a = await requireAdmin(); const id = clean(fd.get("id"), 40); await db().from("job_reports").update({ status: "resolved" }).eq("id", id); await audit(a.id, "report_resolved", id); bounce("/admin/jobs", "Report resolved.", true); }
export async function saveSettings(fd: FormData) {
  const a = await requireAdmin(); const put = async (key: string, value: any) => { await db().from("settings").upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" }); };
  const clamp = (v: number | null, lo: number, hi: number, d: number) => Math.max(lo, Math.min(hi, Math.round(v ?? d)));
  await put("trial.agency", { enabled: fd.get("ag_on") === "on", days: clamp(num(fd.get("ag_days")), 1, 365, 15), posts: clamp(num(fd.get("ag_posts")), 0, 500, 5) });
  await put("trial.employer", { enabled: fd.get("em_on") === "on", days: clamp(num(fd.get("em_days")), 1, 365, 15), posts: clamp(num(fd.get("em_posts")), 0, 500, 1) });
  await put("starter", { employer_active_limit: clamp(num(fd.get("st_emp")), 0, 100, 1), agency_active_limit: clamp(num(fd.get("st_ag")), 0, 100, 0) });
  await put("moderation", { require_verification: fd.get("req_ver") === "on", require_job_review: fd.get("req_rev") === "on", job_days: clamp(num(fd.get("job_days")), 1, 365, 30) });
  await audit(a.id, "settings_saved", "settings"); bounce("/admin/settings", "Settings saved. They apply to organisations registered from now on; existing trials keep their own dates and counts.", true);
}
