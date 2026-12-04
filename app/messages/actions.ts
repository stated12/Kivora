"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, appAccess } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean, cleanLong } from "@/lib/format";
import { isTimezone } from "@/lib/world";
import { zonedToUtc } from "@/lib/tz";
import { notify, notifyOrg, audit } from "@/lib/notify";
const CLOSED = ["withdrawn", "rejected", "no_show", "offer_declined"];
const go = (id: string, msg: string, ok = false): never => redirect(`/messages/${id}?${ok ? "ok" : "e"}=${encodeURIComponent(msg)}`);
async function tell(acc: NonNullable<Awaited<ReturnType<typeof appAccess>>>, id: string, title: string, body?: string) {
  const n = { title, body, href: `/messages/${id}`, email: true }; if (acc.side === "candidate") await notifyOrg(acc.a.job.org_id, n); else await notify(acc.a.candidate_id, n);
}
export async function sendMessage(fd: FormData) {
  const p = await requireUser("/candidate/applications"); const id = clean(fd.get("id"), 40); const acc = await appAccess(id, p.id); if (!acc) redirect("/");
  if (CLOSED.includes(acc.a.status)) go(id, "This application is closed, so messages are switched off."); const body = cleanLong(fd.get("body"), 1000); if (!body) go(id, "Write a message first.");
  if (!(await allow("msg", 30, 600, p.id))) go(id, "You are sending messages too quickly. Please wait a few minutes.");
  const { error } = await db().from("messages").insert({ application_id: id, sender_id: p.id, sender_side: acc.side, body }); if (error) go(id, "Could not send. Please try again.");
  await tell(acc, id, `New message about ${acc.a.job.title}`, body.slice(0, 120)); revalidatePath(`/messages/${id}`); go(id, "Sent.", true);
}
export async function proposeInterview(fd: FormData) {
  const p = await requireUser("/org"); const id = clean(fd.get("id"), 40); const acc = await appAccess(id, p.id); if (!acc || acc.side !== "employer") redirect("/");
  if (!["shortlisted", "interview_scheduled"].includes(acc.a.status)) go(id, "Shortlist the candidate before scheduling an interview.");
  const tz = clean(fd.get("tz"), 60) || "Asia/Kolkata"; if (!isTimezone(tz)) go(id, "Choose a valid time zone."); const when = zonedToUtc(clean(fd.get("when"), 16), tz);
  if (!when || when.getTime() < Date.now() + 30 * 60000 || when.getTime() > Date.now() + 90 * 86400000) return go(id, "Choose a time at least 30 minutes from now and within 90 days.");
  const mode = clean(fd.get("mode"), 10); if (!["video", "phone", "onsite"].includes(mode)) go(id, "Choose how the interview will happen."); const dur = Math.floor(Number(fd.get("dur"))); if (!(dur >= 10 && dur <= 480)) go(id, "Duration must be 10 to 480 minutes.");
  const loc = clean(fd.get("location"), 300); if (mode !== "phone" && !loc) go(id, mode === "video" ? "Add the meeting link." : "Add the address."); if (mode === "video" && !/^https:\/\//i.test(loc)) go(id, "The meeting link must start with https://.");
  if (!(await allow("intv", 20, 3600, p.id))) go(id, "Too many interview proposals. Try again later.");
  await db().from("interviews").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("application_id", id).eq("status", "proposed");
  const { error } = await db().from("interviews").insert({ application_id: id, proposed_by: p.id, starts_at: when.toISOString(), tz, duration_min: dur, mode, location: loc || null, note: clean(fd.get("note"), 300) || null }); if (error) go(id, "Could not save the interview.");
  if (acc.a.status === "shortlisted") { const { data } = await db().rpc("set_application_status", { p_app: id, p_actor: p.id, p_to: "interview_scheduled", p_note: "Interview proposed" }); if (!data?.ok) go(id, "Interview saved, but the status could not be updated."); }
  await audit(p.id, "interview_proposed", id, { at: when.toISOString() }); await tell(acc, id, `Interview proposed for ${acc.a.job.title}`, "Open to confirm or decline."); go(id, "Interview proposed. The candidate has been notified.", true);
}
export async function respondInterview(fd: FormData) {
  const p = await requireUser("/candidate/applications"); const id = clean(fd.get("id"), 40), iid = clean(fd.get("iid"), 40), act = clean(fd.get("act"), 10); const acc = await appAccess(id, p.id); if (!acc) redirect("/");
  const to = acc.side === "candidate" ? ({ confirm: "confirmed", decline: "declined" } as Record<string, string>)[act] : act === "cancel" ? "cancelled" : undefined; if (!to) go(id, "That action is not available.");
  const from = acc.side === "candidate" ? ["proposed"] : ["proposed", "confirmed"];
  const { data } = await db().from("interviews").update({ status: to, responded_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", iid).eq("application_id", id).in("status", from).select("id"); if (!data?.length) go(id, "That interview can no longer be changed.");
  await tell(acc, id, `Interview ${to} for ${acc.a.job.title}`); revalidatePath(`/messages/${id}`); go(id, "Done.", true);
}
