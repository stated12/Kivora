"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { clean, cleanLong, list, num, isPhone, normPhone } from "@/lib/format";
import { toMinor, isCountry, isCurrency, isTimezone } from "@/lib/world";
import { validCoord } from "@/lib/geo";
import { uploadPrivate } from "@/lib/upload";
import { notifyOrg, notify } from "@/lib/notify";
const lines = (v: FormDataEntryValue | null, max = 10) => String(v ?? "").split("\n").map((s) => s.trim().slice(0, 140)).filter(Boolean).slice(0, max);
export async function saveCandidate(fd: FormData) {
  const p = await requireUser("/candidate/profile"); const next = clean(fd.get("next"), 200); const back = (e: string) => redirect(`/candidate/profile?e=${encodeURIComponent(e)}${next ? "&next=" + encodeURIComponent(next) : ""}`);
  const name = clean(fd.get("full_name"), 80), phone = normPhone(clean(fd.get("phone"), 20));
  if (name.length < 2) back("Enter your name."); if (phone && !isPhone(phone)) back("Enter your phone number with country code, e.g. +44 7700 900123.");
  const city = clean(fd.get("current_city"), 60); if (!city) back("Enter your current city.");
  const ccountry = clean(fd.get("country"), 2).toUpperCase(), scur = clean(fd.get("salary_currency"), 3).toUpperCase(), ctz = clean(fd.get("timezone"), 60);
  if (!isCountry(ccountry)) back("Choose your country."); if (scur && !isCurrency(scur)) back("Choose a valid currency."); if (ctz && !isTimezone(ctz)) back("Choose a valid time zone."); if (fd.get("expected_salary") && !scur) back("Choose the currency for your expected pay.");
  const lat = num(fd.get("lat")), lng = num(fd.get("lng")); const hasPin = validCoord(lat, lng);
  const avail = ["active", "open", "interviewing", "offer", "not_looking", "from_date"].includes(String(fd.get("availability"))) ? String(fd.get("availability")) : "open";
  const per = ["hour", "day", "week", "month", "year"].includes(String(fd.get("salary_period"))) ? String(fd.get("salary_period")) : "month";
  const cv = await uploadPrivate(fd.get("cv"), `cv/${p.id}`); if (cv.error) back(cv.error);
  const { data: old } = await db().from("candidates").select("lat,lng,availability").eq("user_id", p.id).maybeSingle();
  const row: any = { user_id: p.id, headline: clean(fd.get("headline"), 100) || null, summary: cleanLong(fd.get("summary"), 1200) || null, current_city: city, current_locality: clean(fd.get("current_locality"), 80) || null, postal_code: clean(fd.get("postal_code"), 12) || null,
    lat: hasPin ? lat : null, lng: hasPin ? lng : null, max_commute_km: num(fd.get("max_commute_km")), relocation: fd.get("relocation") === "on",
    work_modes: fd.getAll("work_modes").map(String).filter((x) => ["onsite", "hybrid", "remote"].includes(x)), employment_types: fd.getAll("employment_types").map(String).filter((x) => ["full_time", "part_time", "contract", "temporary", "freelance", "internship", "apprenticeship"].includes(x)),
    preferred_localities: list(fd.get("preferred_localities"), 10), expected_salary_paise: toMinor(num(fd.get("expected_salary")), scur || "USD"), salary_currency: scur || null, country: ccountry || null, timezone: ctz || null, salary_period: per, languages: list(fd.get("languages"), 10),
    availability: avail, available_from: avail === "from_date" ? clean(fd.get("available_from"), 10) || null : null, availability_confirmed_at: new Date().toISOString(), experience_years: num(fd.get("experience_years")),
    skills: list(fd.get("skills"), 40), education: lines(fd.get("education")), experience: lines(fd.get("experience")), certifications: lines(fd.get("certifications")),
    visible: fd.get("visible") === "on", share_contact: fd.get("share_contact") === "on", updated_at: new Date().toISOString() };
  if (cv.path) row.cv_path = cv.path;
  const { error } = await db().from("candidates").upsert(row, { onConflict: "user_id" });
  if (error) { console.error("[candidate] save failed", error.message); back("Could not save your profile. Please try again."); }
  await db().from("profiles").update({ full_name: name, phone: phone || null }).eq("id", p.id);
  if (hasPin && (!old || old.lat !== lat || old.lng !== lng)) await db().from("consents").insert({ user_id: p.id, kind: "location_pin", granted: true, meta: { source: "profile_form" } });
  revalidatePath("/candidate"); redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/candidate?saved=1");
}
export async function withdrawConsentLocation() { const p = await requireUser("/candidate/profile"); await db().from("candidates").update({ lat: null, lng: null }).eq("user_id", p.id); await db().from("consents").insert({ user_id: p.id, kind: "location_pin", granted: false }); redirect("/candidate/profile?ok=" + encodeURIComponent("Your saved map pin was removed.")); }
export async function candidateAction(fd: FormData) {
  const p = await requireUser("/candidate/applications"); const id = clean(fd.get("id"), 40), to = clean(fd.get("to"), 30);
  if (!["withdrawn", "offer_accepted", "offer_declined", "joined"].includes(to)) redirect("/candidate/applications?e=" + encodeURIComponent("Not allowed."));
  const { data, error } = await db().rpc("set_application_status", { p_app: id, p_actor: p.id, p_to: to, p_note: clean(fd.get("note"), 300) });
  if (error || !data?.ok) redirect("/candidate/applications?e=" + encodeURIComponent(data?.error === "bad_transition" ? "That step is not available right now." : "Could not update. Please try again."));
  if (data.org_id && !data.unchanged) await notifyOrg(data.org_id, { title: `Candidate update: ${to.replace("_", " ")}`, body: `${p.full_name || "A candidate"} updated an application.`, href: `/org/jobs/${data.job_id}` });
  revalidatePath("/candidate/applications"); redirect("/candidate/applications?ok=" + encodeURIComponent("Updated."));
}
