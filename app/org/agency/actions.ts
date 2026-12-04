"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, myOrgs } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean, cleanLong } from "@/lib/format";
import { notify, audit } from "@/lib/notify";
const back = (m: string, ok = false): never => redirect(`/org/agency?${ok ? "ok" : "e"}=${encodeURIComponent(m)}`);
async function agency() { const p = await requireUser("/org/agency"); const o = (await myOrgs(p.id)).find((x: any) => x.kind === "agency"); if (!o) back("This area is for recruitment agencies."); return { p, org: o! }; }
const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export async function addClient(fd: FormData) {
  const { p, org } = await agency(); const name = clean(fd.get("name"), 120); if (name.length < 2) back("Enter the client company name.");
  const { error } = await db().from("agency_clients").insert({ agency_org_id: org.id, name, client_key: key(name), contact_name: clean(fd.get("contact_name"), 80) || null, contact_email: clean(fd.get("contact_email"), 120) || null, notes: cleanLong(fd.get("notes"), 500) || null });
  if (error) back(/duplicate|unique/i.test(error.message) ? "You already have a client with that name." : "Could not add the client."); await audit(p.id, "agency_client_added", org.id, { name }); revalidatePath("/org/agency"); back("Client added.", true);
}
export async function addMandate(fd: FormData) {
  const { p, org } = await agency(); const cid = clean(fd.get("client"), 40), title = clean(fd.get("title"), 120); if (title.length < 3) back("Give the mandate a title.");
  const { data: c } = await db().from("agency_clients").select("id").eq("id", cid).eq("agency_org_id", org.id).maybeSingle(); if (!c) back("Choose one of your clients.");
  const d = (k: string) => { const v = clean(fd.get(k), 10); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; }; const s = d("starts_on"), e = d("ends_on"); if (s && e && e < s) back("The end date is before the start date.");
  const { error } = await db().from("mandates").insert({ agency_org_id: org.id, client_id: cid, title, starts_on: s, ends_on: e, exclusive: fd.get("exclusive") === "on", terms_note: cleanLong(fd.get("terms_note"), 500) || null, created_by: p.id }); if (error) back("Could not save the mandate.");
  await audit(p.id, "mandate_added", org.id, { title }); revalidatePath("/org/agency"); back("Mandate added.", true);
}
export async function setMandateStatus(fd: FormData) {
  const { org } = await agency(); const id = clean(fd.get("id"), 40), to = clean(fd.get("to"), 10); if (!["active", "paused", "ended"].includes(to)) back("Invalid status.");
  await db().from("mandates").update({ status: to }).eq("id", id).eq("agency_org_id", org.id); revalidatePath("/org/agency"); back("Mandate updated.", true);
}
/** Asks a candidate for permission to represent them. The reply is always the same, so the form cannot be used to find out who has an account. */
export async function requestRepresentation(fd: FormData) {
  const { p, org } = await agency(); if (org.verification_status !== "verified") back("Your agency must be verified before representing candidates.");
  if (!(await allow("repr", 20, 86400, p.id))) back("Daily request limit reached."); const email = clean(fd.get("email"), 120).toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back("Enter a valid email address.");
  const { data: u } = await db().from("profiles").select("id").eq("email", email).maybeSingle();
  if (u) { const { data: c } = await db().from("candidates").select("user_id").eq("user_id", u.id).maybeSingle(); if (c) { const { data: ex } = await db().from("representations").select("id,status").eq("agency_org_id", org.id).eq("candidate_id", u.id).maybeSingle();
    if (!ex || ["declined", "revoked"].includes(ex.status)) { await db().from("representations").upsert({ agency_org_id: org.id, candidate_id: u.id, status: "pending", requested_by: p.id, requested_at: new Date().toISOString(), responded_at: null }, { onConflict: "agency_org_id,candidate_id" }); await notify(u.id, { title: `${org.name} asks to represent you`, body: "Review and accept or decline. Nothing is shared until you accept.", href: "/candidate/agencies", email: true }); } } }
  back("If a Kivora candidate account exists for that email, a request has been sent. They must accept before you can submit them to a client.", true);
}
const ERR: Record<string, string> = { no_mandate: "Mandate not found.", forbidden: "Not allowed.", mandate_inactive: "That mandate is not active (paused, ended, or outside its dates).", no_consent: "This candidate has not accepted your representation request.", already_submitted: "You already submitted this candidate to this client.", duplicate_other_agency: "This candidate already has an active submission to this client from another agency, so a second submission is not allowed." };
export async function submitCandidate(fd: FormData) {
  const { p, org } = await agency(); if (org.verification_status !== "verified") back("Your agency must be verified before submitting candidates."); if (!(await allow("subm", 40, 86400, p.id))) back("Daily submission limit reached.");
  const { data } = await db().rpc("submit_candidate", { p_mandate: clean(fd.get("mandate"), 40), p_candidate: clean(fd.get("cand"), 40), p_user: p.id, p_note: cleanLong(fd.get("note"), 500) }); if (!data?.ok) back(ERR[data?.error] || "Could not submit.");
  const { data: m } = await db().from("mandates").select("title, client:kv_agency_clients(name)").eq("id", clean(fd.get("mandate"), 40)).maybeSingle(); await notify(clean(fd.get("cand"), 40), { title: `${org.name} submitted your profile to ${m?.client?.name || "a client"}`, body: m?.title, href: "/candidate/agencies", email: true });
  await audit(p.id, "candidate_submitted", clean(fd.get("cand"), 40), { mandate: clean(fd.get("mandate"), 40) }); revalidatePath("/org/agency"); back("Candidate submitted.", true);
}
export async function setSubmissionStatus(fd: FormData) {
  const { org } = await agency(); const id = clean(fd.get("id"), 40), to = clean(fd.get("to"), 12); if (!["interviewing", "placed", "rejected", "withdrawn"].includes(to)) back("Invalid status.");
  const { data } = await db().from("submissions").update({ status: to, updated_at: new Date().toISOString() }).eq("id", id).eq("agency_org_id", org.id).in("status", ["submitted", "interviewing"]).select("candidate_id"); if (!data?.length) back("That submission can no longer be changed.");
  await notify(data[0].candidate_id, { title: `Submission update: ${to}`, href: "/candidate/agencies", email: true }); revalidatePath("/org/agency"); back("Updated.", true);
}
