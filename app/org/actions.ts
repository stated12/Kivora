"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { clean, cleanLong, list, num, slugify, randomSuffix, normPhone } from "@/lib/format";
import { toMinor, isCountry, isCurrency, isTimezone } from "@/lib/world";
import { validCoord } from "@/lib/geo";
import { uploadPrivate } from "@/lib/upload";
import { notify, notifyOrg, audit } from "@/lib/notify";
const WRITE = ["owner", "admin", "recruiter", "hiring_manager"];
async function memberOf(userId: string, orgId: string) { const { data } = await db().from("org_members").select("role").eq("org_id", orgId).eq("user_id", userId).maybeSingle(); return data?.role as string | undefined; }
/** Loads a job ONLY if the signed-in user is a member of its organisation. This check (not a hidden button) is what stops one organisation touching another's jobs. */
async function ownJob(userId: string, jobId: string) {
  const { data: j } = await db().from("jobs").select("*").eq("id", jobId).maybeSingle(); if (!j) return null;
  const role = await memberOf(userId, j.org_id); if (!role || !WRITE.includes(role)) return null; return { j, role };
}
const NO = (path = "/org"): never => redirect(`${path}?e=${encodeURIComponent("You do not have access to that.")}`);
const ERR: Record<string, string> = { incomplete: "Complete the required fields first: title, description, category, job type, work mode, and for on-site or hybrid roles the city and street address.", unverified: "Your organisation must be verified before jobs go live. Add your registration number and upload a verification document in Settings.", no_entitlement: "You have no free or paid posts left. Your live jobs stay live. Buy more posts under Billing (from the Organisation menu or /org/billing).", forbidden: "You do not have permission to publish for this organisation.", bad_state: "This job cannot be published from its current state.", not_found: "Job not found." };
export async function saveJob(fd: FormData) {
  const p = await requireUser("/org"); const id = clean(fd.get("id"), 40); const orgId = clean(fd.get("org_id"), 40);
  const role = await memberOf(p.id, orgId); if (!role || !WRITE.includes(role)) NO();
  const back = (e: string) => redirect(`/org/jobs/${id || "new"}?${id ? "" : `cat=${encodeURIComponent(clean(fd.get("cat"), 60))}&`}e=${encodeURIComponent(e)}`);
  const title = clean(fd.get("title"), 120); if (title.length < 3) back("Enter a job title.");
  const { data: cat } = await db().from("categories").select("id,fields").eq("slug", clean(fd.get("cat"), 60)).maybeSingle(); if (!cat) back("Choose a category.");
  const cf: Record<string, string> = {}; for (const f of (cat.fields || []) as any[]) { const v = clean(fd.get("cf_" + f.key), 120); if (v) cf[f.key] = v; }
  const currency = clean(fd.get("currency"), 3).toUpperCase(), country = clean(fd.get("country"), 2).toUpperCase(), tz = clean(fd.get("timezone"), 60);
  if (country && !isCountry(country)) back("Choose a valid country."); if (currency && !isCurrency(currency)) back("Choose a valid currency."); if (tz && !isTimezone(tz)) back("Choose a valid time zone.");
  const sMin = toMinor(num(fd.get("salary_min")), currency || "USD"), sMax = toMinor(num(fd.get("salary_max")), currency || "USD"); if ((sMin != null || sMax != null) && !currency) back("Choose the currency for the pay you entered."); if (sMin != null && sMax != null && sMax < sMin) back("Maximum pay cannot be lower than minimum pay.");
  const lat = num(fd.get("lat")), lng = num(fd.get("lng")); const pin = validCoord(lat, lng);
  const { data: org } = await db().from("organisations").select("kind").eq("id", orgId).maybeSingle();
  const agency = org?.kind === "agency"; const rep = agency && fd.get("represents_client") === "on"; const clientName = clean(fd.get("client_name"), 100);
  if (rep && !clientName) back("Enter the client name for a vacancy posted on behalf of a client.");
  const row: any = { title, category_id: cat.id, description: cleanLong(fd.get("description"), 6000) || null, employment_type: clean(fd.get("employment_type"), 20) || null, work_mode: clean(fd.get("work_mode"), 10) || null,
    openings: Math.max(1, Math.min(500, Math.round(num(fd.get("openings")) || 1))), exp_min: num(fd.get("exp_min")), exp_max: num(fd.get("exp_max")), education: clean(fd.get("education"), 100) || null, skills: list(fd.get("skills"), 25), desirable_skills: list(fd.get("desirable_skills"), 25),
    currency: currency || null, country: country || null, timezone: tz || null, salary_min_paise: sMin, salary_max_paise: sMax, salary_period: sMin != null || sMax != null ? (clean(fd.get("salary_period"), 10) || "month") : null, shifts: clean(fd.get("shifts"), 120) || null, workdays: clean(fd.get("workdays"), 80) || null, deadline: clean(fd.get("deadline"), 10) || null,
    address: clean(fd.get("address"), 200) || null, locality: clean(fd.get("locality"), 80) || null, city: clean(fd.get("city"), 60) || null, state: clean(fd.get("state"), 60) || null, postal_code: clean(fd.get("postal_code"), 12) || null, lat: pin ? lat : null, lng: pin ? lng : null,
    transport: clean(fd.get("transport"), 120) || null, accommodation: fd.get("accommodation") === "on", relocation_support: fd.get("relocation_support") === "on", category_fields: cf, represents_client: rep, client_name: rep ? clientName : null, updated_at: new Date().toISOString() };
  let jobId = id;
  if (id) { const own = await ownJob(p.id, id); if (!own || own.j.org_id !== orgId) NO(); const { error } = await db().from("jobs").update(row).eq("id", id); if (error) { console.error("[job] update", error.message); back("Could not save. Please try again."); } }
  else { row.org_id = orgId; row.posted_by = p.id; row.slug = slugify(title) + "-" + randomSuffix(); row.status = "draft"; const { data, error } = await db().from("jobs").insert(row).select("id").single(); if (error) { console.error("[job] insert", error.message); back("Could not save. Please try again."); } jobId = data.id; }
  const { count } = await db().from("applications").select("id", { count: "exact", head: true }).eq("job_id", jobId);
  if (!count) { await db().from("job_questions").delete().eq("job_id", jobId); const qs: any[] = [];
    for (let i = 0; i < 5; i++) { const q = clean(fd.get("q" + i), 200); if (!q) continue; const kind = ["text", "yesno", "choice"].includes(String(fd.get("qk" + i))) ? String(fd.get("qk" + i)) : "text"; qs.push({ job_id: jobId, question: q, kind, options: kind === "choice" ? list(fd.get("qo" + i), 8) : [], required: fd.get("qr" + i) === "on", sort: i }); }
    if (qs.length) await db().from("job_questions").insert(qs); }
  revalidatePath(`/org/jobs/${jobId}`); redirect(`/org/jobs/${jobId}?ok=${encodeURIComponent(id ? "Saved." : "Draft saved. Review it and press Publish when ready.")}`);
}
export async function publishJob(fd: FormData) {
  const p = await requireUser("/org"); const id = clean(fd.get("id"), 40); const own = await ownJob(p.id, id); if (!own) return NO();
  const { data, error } = await db().rpc("publish_job", { p_job: id, p_user: p.id, p_admin: false });
  if (error) { console.error("[publish]", error.message); redirect(`/org/jobs/${id}?e=${encodeURIComponent("Could not publish. Please try again.")}`); }
  if (!data?.ok) redirect(`/org/jobs/${id}?e=${encodeURIComponent(ERR[data?.error] || "Could not publish.")}`);
  revalidatePath("/jobs"); revalidatePath("/org");
  redirect(`/org/jobs/${id}?ok=${encodeURIComponent(data.status === "submitted" ? "Submitted for review. It goes live once approved." : data.consumed ? "Published. One post was used from your allowance." : "Published.")}`);
}
export async function jobStatus(fd: FormData) {
  const p = await requireUser("/org"); const id = clean(fd.get("id"), 40), to = clean(fd.get("to"), 12); const own = await ownJob(p.id, id); if (!own) return NO();
  const allowed: Record<string, string[]> = { published: ["paused", "closed", "filled"], paused: ["closed", "filled"], draft: ["closed"], submitted: ["draft", "closed"], expired: ["closed"] };
  if (!["paused", "closed", "filled", "draft"].includes(to) || !(allowed[own.j.status] || []).includes(to)) redirect(`/org/jobs/${id}?e=${encodeURIComponent("That change is not available.")}`);
  await db().from("jobs").update({ status: to, updated_at: new Date().toISOString() }).eq("id", id); revalidatePath("/jobs"); revalidatePath("/org");
  redirect(`/org/jobs/${id}?ok=${encodeURIComponent(to === "paused" ? "Paused. Resume any time without using another post." : "Updated.")}`);
}
/** Reopening a closed or expired job is a NEW vacancy: it becomes a copy (draft) and publishing it uses a post. */
export async function duplicateJob(fd: FormData) {
  const p = await requireUser("/org"); const id = clean(fd.get("id"), 40); const own = await ownJob(p.id, id); if (!own) return NO();
  const { id: _i, created_at: _c, updated_at: _u, search: _s, consumed_at: _ca, consumption_source: _cs, published_at: _pa, expires_at: _ea, status: _st, slug: _sl, ...copy } = own.j as any;
  const { data, error } = await db().from("jobs").insert({ ...copy, title: own.j.title, slug: slugify(own.j.title) + "-" + randomSuffix(), status: "draft", posted_by: p.id }).select("id").single();
  if (error) redirect(`/org/jobs/${id}?e=${encodeURIComponent("Could not duplicate.")}`);
  const { data: qs } = await db().from("job_questions").select("question,kind,options,required,sort").eq("job_id", id); if (qs?.length) await db().from("job_questions").insert(qs.map((q: any) => ({ ...q, job_id: data.id })));
  redirect(`/org/jobs/${data.id}?ok=${encodeURIComponent("A new draft was created. Publishing it uses one post.")}`);
}
export async function applicantStatus(fd: FormData) {
  const p = await requireUser("/org"); const appId = clean(fd.get("app"), 40), to = clean(fd.get("to"), 30), jobId = clean(fd.get("job"), 40);
  const { data, error } = await db().rpc("set_application_status", { p_app: appId, p_actor: p.id, p_to: to, p_note: clean(fd.get("note"), 300) });
  if (error || !data?.ok) redirect(`/org/jobs/${jobId}?e=${encodeURIComponent(data?.error === "bad_transition" ? "That step is not allowed from the current status." : data?.error === "forbidden" ? "You do not have access." : "Could not update.")}`);
  if (!data.unchanged) await notify(data.candidate_id, { title: `Application update: ${to.replace(/_/g, " ")}`, body: clean(fd.get("note"), 200) || undefined, href: "/candidate/applications", email: true });
  revalidatePath(`/org/jobs/${jobId}`); redirect(`/org/jobs/${jobId}?ok=${encodeURIComponent("Status updated.")}#a-${appId}`);
}
export async function saveInternalNote(fd: FormData) {
  const p = await requireUser("/org"); const appId = clean(fd.get("app"), 40), jobId = clean(fd.get("job"), 40); const own = await ownJob(p.id, jobId); if (!own) return NO();
  const { data: a } = await db().from("applications").select("id").eq("id", appId).eq("job_id", jobId).maybeSingle(); if (!a) NO();
  await db().from("applications").update({ internal_note: cleanLong(fd.get("note"), 1000) || null }).eq("id", appId); redirect(`/org/jobs/${jobId}?ok=${encodeURIComponent("Internal note saved. Candidates never see it.")}#a-${appId}`);
}
export async function saveOrg(fd: FormData) {
  const p = await requireUser("/org"); const orgId = clean(fd.get("org_id"), 40); const role = await memberOf(p.id, orgId); if (!role || !["owner", "admin"].includes(role)) NO("/org/settings");
  const { error } = await db().from("organisations").update({ about: cleanLong(fd.get("about"), 1500) || null, website: clean(fd.get("website"), 120) || null, city: clean(fd.get("city"), 60) || null, state: clean(fd.get("state"), 60) || null, address: clean(fd.get("address"), 200) || null, postal_code: clean(fd.get("postal_code"), 12) || null, contact_phone: normPhone(clean(fd.get("contact_phone"), 20)) || null }).eq("id", orgId);
  redirect(`/org/settings?${error ? "e=" + encodeURIComponent("Could not save.") : "ok=1"}`);
}
export async function submitVerification(fd: FormData) {
  const p = await requireUser("/org/settings"); const orgId = clean(fd.get("org_id"), 40); const role = await memberOf(p.id, orgId); if (!role || !["owner", "admin"].includes(role)) NO("/org/settings");
  const reg = clean(fd.get("registration_no"), 40); const up = await uploadPrivate(fd.get("doc"), `verification/${orgId}`);
  if (up.error) redirect(`/org/settings?e=${encodeURIComponent(up.error)}`);
  const { data: o } = await db().from("organisations").select("verification_doc,registration_no").eq("id", orgId).maybeSingle();
  if (!up.path && !o?.verification_doc) redirect(`/org/settings?e=${encodeURIComponent("Upload a verification document (for example GST certificate, incorporation certificate or shop licence).")}`);
  await db().from("organisations").update({ registration_no: reg || o?.registration_no || null, ...(up.path ? { verification_doc: up.path } : {}), verification_status: "pending", verification_note: null }).eq("id", orgId);
  await audit(p.id, "verification_submitted", orgId); redirect(`/org/settings?ok=${encodeURIComponent("Submitted. We will review it and notify you.")}`);
}
export async function addMember(fd: FormData) {
  const p = await requireUser("/org/settings"); const orgId = clean(fd.get("org_id"), 40); const role = await memberOf(p.id, orgId); if (!role || !["owner", "admin"].includes(role)) NO("/org/settings");
  const email = clean(fd.get("email"), 120).toLowerCase(); const r = ["admin", "recruiter", "hiring_manager"].includes(String(fd.get("role"))) ? String(fd.get("role")) : "recruiter";
  const { data: u } = await db().from("profiles").select("id").ilike("email", email).maybeSingle();
  if (!u) redirect(`/org/settings?e=${encodeURIComponent("No Kivora account uses that email yet. Ask them to register first (any account type), then add them here.")}`);
  const { error } = await db().from("org_members").upsert({ org_id: orgId, user_id: u.id, role: r }, { onConflict: "org_id,user_id" });
  if (error) redirect(`/org/settings?e=${encodeURIComponent("Could not add the member.")}`);
  await notify(u.id, { title: "You were added to an organisation on Kivora", href: "/org" }); await notifyOrg(orgId, { title: "Team member added", body: email });
  redirect(`/org/settings?ok=${encodeURIComponent("Added. Team members share the organisation's free posts. Adding people never creates extra posts.")}`);
}
export async function removeMember(fd: FormData) {
  const p = await requireUser("/org/settings"); const orgId = clean(fd.get("org_id"), 40), uid = clean(fd.get("user"), 40); const role = await memberOf(p.id, orgId); if (!role || !["owner", "admin"].includes(role)) NO("/org/settings");
  const { data: tgt } = await db().from("org_members").select("role").eq("org_id", orgId).eq("user_id", uid).maybeSingle(); if (!tgt || tgt.role === "owner") redirect(`/org/settings?e=${encodeURIComponent("The owner cannot be removed.")}`);
  await db().from("org_members").delete().eq("org_id", orgId).eq("user_id", uid); redirect("/org/settings?ok=1");
}
