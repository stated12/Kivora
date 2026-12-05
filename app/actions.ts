"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { authClient } from "@/lib/supabase-server";
import { allow } from "@/lib/ratelimit";
import { clean, isPhone, normPhone, slugify, randomSuffix } from "@/lib/format";
import { isCountry, isTimezone } from "@/lib/world";
import { requireUser } from "@/lib/session";

const safeNext = (n: string) => (n.startsWith("/") && !n.startsWith("//") ? n : "/");
export async function login(fd: FormData) {
  const next = safeNext(clean(fd.get("next"), 200) || "/");
  if (!(await allow("login", 15, 600))) redirect(`/login?e=rate&next=${encodeURIComponent(next)}`);
  const em = clean(fd.get("email"), 120).toLowerCase();
  if (!(await allow("loginmail", 8, 600, em))) redirect(`/login?e=rate&next=${encodeURIComponent(next)}`);
  const { error } = await (await authClient()).auth.signInWithPassword({ email: em, password: String(fd.get("password") || "") });
  if (error) redirect(`/login?e=bad&next=${encodeURIComponent(next)}`);
  redirect(next);
}
async function makeOrg(userId: string, kind: string, fd: FormData): Promise<string | null> {
  const name = clean(fd.get("org_name"), 100), city = clean(fd.get("city"), 60), state = clean(fd.get("state"), 60), country = clean(fd.get("country"), 2).toUpperCase(), tz = clean(fd.get("timezone"), 60), reg = clean(fd.get("reg_no"), 40), phone = normPhone(clean(fd.get("org_phone"), 20));
  if (name.length < 2 || city.length < 2) return "Enter the organisation name and city.";
  if (!isCountry(country)) return "Choose the country your organisation is registered in.";
  const slug = slugify(name) + "-" + randomSuffix();
  const { error } = await db().rpc("register_org", { p_user: userId, p_kind: kind, p_name: name, p_slug: slug, p_city: city, p_state: state, p_reg_no: reg, p_phone: phone, p_country: country, p_tz: tz && isTimezone(tz) ? tz : null });
  if (error) { console.error("[register_org]", error.message); return "Could not create the organisation. Please try again."; }
  return null;
}
export async function register(fd: FormData) {
  const type = ["candidate", "employer", "agency", "seeker", "provider"].includes(String(fd.get("type"))) ? String(fd.get("type")) : "candidate";
  const back = (e: string) => redirect(`/register?type=${type}&e=${encodeURIComponent(e)}`);
  if (!(await allow("register", 6, 3600))) back("Too many attempts. Please try again in a while.");
  const email = clean(fd.get("email"), 120).toLowerCase(), password = String(fd.get("password") || ""), name = clean(fd.get("name"), 80), phone = normPhone(clean(fd.get("phone"), 20));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back("Enter a valid email address.");
  if (password.length < 8) back("Password must be at least 8 characters.");
  if (name.length < 2) back("Enter your name.");
  if (!isPhone(phone)) back("Enter your phone number with country code, e.g. +44 7700 900123.");
  if (fd.get("agree") !== "on") back("Please accept the terms and privacy policy.");
  const { data: created, error } = await db().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name, phone } });
  if (error) back(/already|registered|exists/i.test(error.message) ? "An account with this email already exists. Sign in instead." : "Could not create the account. Please try again.");
  const uid = created.user.id;
  await db().from("profiles").upsert({ id: uid, email, full_name: name, phone, role: "candidate", country: isCountry(clean(fd.get("country_home"), 2).toUpperCase()) ? clean(fd.get("country_home"), 2).toUpperCase() : null }, { onConflict: "id" });
  await db().from("consents").insert({ user_id: uid, kind: "terms_privacy", granted: true, meta: { at_signup: true } });
  if (type === "employer" || type === "agency") { const e = await makeOrg(uid, type, fd); if (e) back(e); }
  const { error: se } = await (await authClient()).auth.signInWithPassword({ email, password });
  redirect(se ? "/login" : type === "seeker" ? "/local" : type === "provider" ? "/local/join" : type === "candidate" ? "/candidate/profile?welcome=1" : "/org?welcome=1");
}
/** A signed-in person adds an employer or agency organisation to their account. */
export async function createOrg(fd: FormData) {
  const p = await requireUser("/register"); const type = String(fd.get("type")) === "agency" ? "agency" : "employer";
  if (!(await allow("createorg", 5, 3600))) redirect(`/register?type=${type}&e=${encodeURIComponent("Too many attempts. Try again later.")}`);
  const e = await makeOrg(p.id, type, fd); if (e) redirect(`/register?type=${type}&e=${encodeURIComponent(e)}`);
  redirect("/org?welcome=1");
}
export async function logout() { await (await authClient()).auth.signOut(); redirect("/"); }
export async function requestReset(fd: FormData) {
  if (!(await allow("reset", 5, 3600))) redirect("/forgot?e=rate");
  const email = clean(fd.get("email"), 120).toLowerCase();
  if (email.includes("@")) {
    const h = await headers(); const origin = process.env.NEXT_PUBLIC_SITE_URL || `https://${h.get("x-forwarded-host") || h.get("host")}`;
    try { await (await authClient()).auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/reset` }); } catch (e: any) { console.error("[reset] failed:", e?.message || e); }
  }
  redirect("/forgot?sent=1");
}
export async function setNewPassword(fd: FormData) {
  const pw = String(fd.get("password") || ""), again = String(fd.get("again") || "");
  if (pw.length < 8 || pw !== again) redirect("/reset?e=invalid");
  const { error } = await (await authClient()).auth.updateUser({ password: pw });
  if (error) redirect("/reset?e=expired");
  redirect("/login?e=reset");
}
export async function markNotificationsRead() { const p = await requireUser("/notifications"); await db().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", p.id).is("read_at", null); redirect("/notifications"); }
