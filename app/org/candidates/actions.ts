"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean, cleanLong } from "@/lib/format";
import { notify, audit } from "@/lib/notify";
const back = (qs: string, m: string, ok = false): never => redirect(`/org/candidates?${qs}${qs ? "&" : ""}${ok ? "ok" : "e"}=${encodeURIComponent(m)}`);
/** Invite a visible candidate to apply for one of this organisation's live jobs. The candidate decides whether to apply. No contact details are revealed. */
export async function inviteCandidate(fd: FormData) {
  const { p, org } = await requireOrg("/org/candidates"); const qs = clean(fd.get("qs"), 300); const cid = clean(fd.get("cand"), 40), jid = clean(fd.get("job"), 40);
  if (org.verification_status !== "verified") back(qs, "Only verified organisations can invite candidates. Complete verification first.");
  if (!(await allow("invite", 15, 86400, p.id))) back(qs, "Daily invitation limit reached. Try again tomorrow.");
  const { data: j } = await db().from("jobs").select("id,title,slug,status,expires_at,org_id").eq("id", jid).eq("org_id", org.id).maybeSingle(); if (!j || j.status !== "published" || !j.expires_at || new Date(j.expires_at) < new Date()) back(qs, "Choose one of your live jobs.");
  const { data: c } = await db().from("candidates").select("user_id,visible").eq("user_id", cid).maybeSingle(); if (!c || c.visible === false) back(qs, "That candidate is not available.");
  const { data: ex } = await db().from("applications").select("id").eq("job_id", jid).eq("candidate_id", cid).maybeSingle(); if (ex) back(qs, "That candidate has already applied.");
  const { error } = await db().from("invites").insert({ org_id: org.id, job_id: jid, candidate_id: cid, invited_by: p.id, message: cleanLong(fd.get("message"), 300) || null }); if (error) back(qs, /duplicate|unique/i.test(error.message) ? "You already invited this candidate to that job." : "Could not send the invitation.");
  await notify(cid, { title: `${org.name} invited you to apply`, body: j.title, href: `/jobs/${j.slug}`, email: true }); await audit(p.id, "candidate_invited", cid, { job: jid }); back(qs, "Invitation sent. The candidate decides whether to apply.", true);
}
