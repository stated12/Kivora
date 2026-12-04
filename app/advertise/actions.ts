"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { authClient } from "@/lib/supabase-server";
import { allow } from "@/lib/ratelimit";
import { clean, isPhone, normPhone } from "@/lib/format";
import { isCountry, isTimezone } from "@/lib/world";
import { requireUser, requireAdvertiser, myAdvertiser } from "@/lib/session";
import { notify, audit } from "@/lib/notify";
import { safeUrl, uploadAdImage, ADV_CATEGORIES } from "@/lib/ads";
const go = (path: string, msg: string, ok = false): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${ok ? "ok" : "e"}=${encodeURIComponent(msg)}`);
const KINDS = ["individual", "business"];
function advFields(fd: FormData) {
  const kind = KINDS.includes(String(fd.get("kind"))) ? String(fd.get("kind")) : "business"; const country = clean(fd.get("country"), 2).toUpperCase();
  const cat = clean(fd.get("category"), 30); return { ...(ADV_CATEGORIES.some((c) => c[0] === cat) ? { category: cat } : {}), kind, business_name: clean(fd.get("business_name"), 100), contact_name: clean(fd.get("contact_name"), 80), country, city: clean(fd.get("city"), 60) || null, address: clean(fd.get("address"), 200) || null, tax_id: clean(fd.get("tax_id"), 30) || null, website: (() => { const w = clean(fd.get("website"), 200); return w ? safeUrl(w) : null; })() };
}
const advError = (f: ReturnType<typeof advFields>) => f.business_name.length < 2 ? "Enter your business or brand name." : f.contact_name.length < 2 ? "Enter a contact name." : !isCountry(f.country) ? "Choose your country." : null;
/** New person: creates the account AND the advertiser profile. No organisation or vacancy is involved. */
export async function registerAdvertiser(fd: FormData) {
  const back = (e: string) => go("/advertise/register", e);
  if (!(await allow("reg_adv", 6, 3600))) back("Too many attempts. Please try again in a while.");
  const email = clean(fd.get("email"), 120).toLowerCase(), password = String(fd.get("password") || ""), phone = normPhone(clean(fd.get("phone"), 20)); const f = advFields(fd);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back("Enter a valid email address."); if (password.length < 8) back("Password must be at least 8 characters.");
  if (!isPhone(phone)) back("Enter your phone number with country code, e.g. +44 7700 900123."); const ae = advError(f); if (ae) back(ae); if (fd.get("agree") !== "on") back("Please accept the terms, privacy policy and advertising policy.");
  const { data: created, error } = await db().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: f.contact_name, phone } });
  if (error) back(/already|registered|exists/i.test(error.message) ? "An account with this email already exists. Sign in, then add an advertiser profile." : "Could not create the account. Please try again.");
  const uid = created.user.id;
  await db().from("profiles").upsert({ id: uid, email, full_name: f.contact_name, phone, role: "advertiser", country: f.country }, { onConflict: "id" });
  await db().from("consents").insert({ user_id: uid, kind: "terms_privacy_advertising", granted: true, meta: { at_signup: true } });
  const { error: ie } = await db().from("advertisers").insert({ user_id: uid, ...f }); if (ie) { console.error("[advertiser insert]", ie.message); back("Account created, but the advertiser profile failed. Sign in and try again."); }
  await audit(uid, "advertiser_registered", uid, { kind: f.kind });
  const { error: se } = await (await authClient()).auth.signInWithPassword({ email, password }); redirect(se ? "/login" : "/advertise/dashboard?welcome=1");
}
/** Someone already signed in (candidate, employer...) adds an advertiser profile. Their other access is unchanged. */
export async function addAdvertiserProfile(fd: FormData) {
  const p = await requireUser("/advertise/register"); if (!(await allow("add_adv", 5, 3600))) go("/advertise/register", "Too many attempts.");
  if (await myAdvertiser(p.id)) redirect("/advertise/dashboard"); const f = advFields(fd); const ae = advError(f); if (ae) go("/advertise/register", ae); if (fd.get("agree") !== "on") go("/advertise/register", "Please accept the advertising policy.");
  const { error } = await db().from("advertisers").insert({ user_id: p.id, ...f }); if (error) { console.error("[advertiser insert]", error.message); go("/advertise/register", /does not exist|schema cache|permission denied/i.test(error.message) ? "The database has not been updated for advertising yet. The site owner must run 00_kivora_ALL.sql in Supabase (the latest one), then try again." : `Could not create the advertiser profile (${String(error.message).slice(0, 140)}). Please send this message to support.`); }
  await db().from("profiles").update({ role: "advertiser" }).eq("id", p.id).eq("role", "candidate"); await audit(p.id, "advertiser_added", p.id, { kind: f.kind }); redirect("/advertise/dashboard?welcome=1");
}
export async function saveAdvertiser(fd: FormData) {
  const { adv } = await requireAdvertiser("/advertise/dashboard"); const f = advFields(fd); const ae = advError(f); if (ae) go("/advertise/billing", ae);
  const { error } = await db().from("advertisers").update({ ...f, updated_at: new Date().toISOString() }).eq("id", adv.id); if (error) go("/advertise/billing", "Could not save."); go("/advertise/billing", "Billing profile saved.", true);
}
const CTAS = ["Learn more", "Apply now", "Visit site", "See jobs", "Contact us", "Get started"];
/** Create or edit a campaign. Everything is validated here, whatever the browser sent. Editing is allowed only before payment or after changes were requested. */
export async function saveCampaign(fd: FormData) {
  const { p, adv } = await requireAdvertiser("/advertise/campaigns/new"); const id = clean(fd.get("id"), 40) || null; const base = id ? `/advertise/campaigns/${id}` : "/advertise/campaigns/new";
  if (adv.status !== "active") go(base, "Your advertiser account is suspended."); if (!(await allow("camp_save", 40, 3600, p.id))) go(base, "Too many saves. Try again later.");
  let existing: any = null; if (id) { const { data } = await db().from("campaigns").select("*").eq("id", id).eq("advertiser_id", adv.id).maybeSingle(); if (!data) go("/advertise/dashboard", "Campaign not found."); existing = data; if (!["draft", "changes_requested", "payment_failed", "pending_payment"].includes(existing.status)) go(base, "This campaign can no longer be edited. Duplicate it to make changes."); }
  const name = clean(fd.get("name"), 80), headline = clean(fd.get("headline"), 60), body = clean(fd.get("body"), 120) || null, description = clean(fd.get("description"), 300) || null, cta = clean(fd.get("cta_label"), 20);
  const objective = ["awareness", "traffic", "hiring_brand"].includes(String(fd.get("objective"))) ? String(fd.get("objective")) : "awareness"; const tz = clean(fd.get("tz"), 60) || "Asia/Kolkata";
  const place = clean(fd.get("placement_id"), 40); const start = clean(fd.get("start_date"), 10); const days = Math.floor(Number(fd.get("days")));
  if (name.length < 3) go(base, "Give the campaign a name (3+ characters)."); if (headline.length < 5) go(base, "The headline needs at least 5 characters."); if (!CTAS.includes(cta)) go(base, "Choose a button label.");
  const url = safeUrl(clean(fd.get("dest_url"), 500)); if (!url) go(base, "Enter a destination link that starts with https:// and points to a public website.");
  if (!isTimezone(tz)) go(base, "Choose a valid time zone."); if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || isNaN(Date.parse(start))) go(base, "Choose a valid start date.");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: tz }); if (start < today) go(base, "The start date cannot be in the past.");
  const { data: pl } = await db().from("ad_placements").select("*").eq("id", place).eq("enabled", true).maybeSingle(); if (!pl) go(base, "Choose a placement.");
  if (!Number.isInteger(days) || days < pl.min_days || days > pl.max_days) go(base, `Duration must be ${pl.min_days} to ${pl.max_days} days for this placement.`);
  const end = new Date(Date.parse(start + "T12:00:00Z") + (days - 1) * 86400000).toISOString().slice(0, 10);
  const countries = fd.getAll("countries").map((x) => String(x).toUpperCase()).filter((c) => isCountry(c)).slice(0, 30); const categories = fd.getAll("categories").map((x) => clean(x as string, 60)).filter(Boolean).slice(0, 20);
  let creative = existing?.creative_path || null; const up = await uploadAdImage(fd.get("image"), adv.id); if (up.error) go(base, up.error); if (up.path) creative = up.path; if (!creative) go(base, "Upload an image for your ad.");
  const row = { advertiser_id: adv.id, name, objective, description, placement_id: place, headline, body, cta_label: cta, dest_url: url, creative_path: creative, start_date: start, days, end_date: end, tz, targeting: { countries, categories }, status: "draft", price: null, amount_paise: null, current_order_id: null, updated_at: new Date().toISOString() };
  let cid = id; if (id) { const { error } = await db().from("campaigns").update(row).eq("id", id).eq("advertiser_id", adv.id); if (error) go(base, "Could not save."); if (existing.status !== "draft") await db().from("campaign_events").insert({ campaign_id: id, actor_id: p.id, actor_kind: "advertiser", from_status: existing.status, to_status: "draft", note: "Edited" }); }
  else { const { data, error } = await db().from("campaigns").insert(row).select("id").single(); if (error || !data) go(base, "Could not save."); cid = data.id; await db().from("campaign_events").insert({ campaign_id: cid, actor_id: p.id, actor_kind: "advertiser", to_status: "draft", note: "Created" }); }
  revalidatePath("/advertise/dashboard"); go(`/advertise/campaigns/${cid}`, "Saved. Check the preview and price, then continue to payment.", true);
}
const SUBMIT_ERR: Record<string, string> = { suspended: "Your advertiser account is suspended.", bad_state: "This campaign cannot be submitted in its current state.", placement_off: "That placement is not available right now.", days_range: "The duration is outside the allowed range for this placement.", start_past: "The start date has passed. Edit the campaign and choose a new date.", bad_url: "The destination link must start with https://.", no_creative: "Upload an image first.", headline: "The headline is too short.", no_capacity: "That placement is fully booked for those dates. Choose other dates or another placement.", forbidden: "Not allowed.", not_found: "Campaign not found." };
export async function submitCampaign(fd: FormData) {
  const { p, adv } = await requireAdvertiser(); const id = clean(fd.get("id"), 40); const { data: own } = await db().from("campaigns").select("id").eq("id", id).eq("advertiser_id", adv.id).maybeSingle(); if (!own) go("/advertise/dashboard", "Campaign not found.");
  if (!(await allow("camp_submit", 20, 3600, p.id))) go(`/advertise/campaigns/${id}`, "Too many attempts.");
  const { data: cfg } = await db().from("settings").select("value").eq("key", "ads").maybeSingle(); if (cfg?.value?.enabled === false) go(`/advertise/campaigns/${id}`, "Advertising is temporarily closed. Please try again later.");
  const { data } = await db().rpc("campaign_submit", { p_campaign: id, p_user: p.id }); if (!data?.ok) go(`/advertise/campaigns/${id}`, SUBMIT_ERR[data?.error] || "Could not continue.");
  if (data.status === "pending_approval") await notify(p.id, { title: "Campaign sent for review", body: "Your changes were submitted. We will review them shortly.", href: `/advertise/campaigns/${id}` });
  revalidatePath("/advertise/dashboard"); go(`/advertise/campaigns/${id}`, data.status === "pending_payment" ? "Ready for payment." : "Submitted for review.", true);
}
/** Advertiser actions on their own campaign: pause, resume, cancel, or reopen an unpaid one for editing. */
export async function campaignAction(fd: FormData) {
  const { p, adv } = await requireAdvertiser(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 12); const to = ({ pause: "paused", resume: "approved", cancel: "cancelled", edit: "draft" } as Record<string, string>)[act];
  const { data: own } = await db().from("campaigns").select("id").eq("id", id).eq("advertiser_id", adv.id).maybeSingle(); if (!own || !to) go("/advertise/dashboard", "Campaign not found.");
  const { data } = await db().rpc("campaign_set_status", { p_campaign: id, p_to: to, p_actor: p.id, p_kind: "advertiser", p_note: null }); if (!data?.ok) go(`/advertise/campaigns/${id}`, "That action is not available in the campaign's current state.");
  if (act === "cancel") await db().from("orders").update({ status: "failed", meta: { cancelled: true } }).eq("campaign_id", id).eq("status", "created");
  revalidatePath("/advertise/dashboard"); go(`/advertise/campaigns/${id}`, "Done.", true);
}
export async function duplicateCampaign(fd: FormData) {
  const { p, adv } = await requireAdvertiser(); const id = clean(fd.get("id"), 40); const { data: c } = await db().from("campaigns").select("*").eq("id", id).eq("advertiser_id", adv.id).maybeSingle(); if (!c) go("/advertise/dashboard", "Campaign not found.");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: c.tz }); const start = c.start_date < today ? today : c.start_date; const end = new Date(Date.parse(start + "T12:00:00Z") + (c.days - 1) * 86400000).toISOString().slice(0, 10);
  const { data: n } = await db().from("campaigns").insert({ advertiser_id: adv.id, name: (c.name + " (copy)").slice(0, 80), objective: c.objective, description: c.description, placement_id: c.placement_id, headline: c.headline, body: c.body, cta_label: c.cta_label, dest_url: c.dest_url, creative_path: c.creative_path, start_date: start, days: c.days, end_date: end, tz: c.tz, targeting: c.targeting, status: "draft" }).select("id").single();
  if (!n) go(`/advertise/campaigns/${id}`, "Could not duplicate."); await db().from("campaign_events").insert({ campaign_id: n.id, actor_id: p.id, actor_kind: "advertiser", to_status: "draft", note: "Duplicated" }); go(`/advertise/campaigns/${n.id}`, "Copied as a new draft.", true);
}
