"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean, cleanLong, slugify, randomSuffix, isPhone, normPhone, list, num } from "@/lib/format";
import { isCountry } from "@/lib/world";
import { notify, audit } from "@/lib/notify";
import { uploadAdImage } from "@/lib/ads";
import { emailUser } from "@/lib/email";
const go = (path: string, msg: string, ok = false): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${ok ? "ok" : "e"}=${encodeURIComponent(msg)}`);
/** Create or update the signed-in person's provider listing. Free. There is no plan, fee or payment anywhere in this flow. */
export async function saveProvider(fd: FormData) {
  const p = await requireUser("/local/join"); const back = (m: string): never => go("/local/join", m); if (!(await allow("ls_save", 20, 3600, p.id))) back("Too many changes. Try again later.");
  const name = clean(fd.get("display_name"), 60), cat = clean(fd.get("category_slug"), 40), headline = clean(fd.get("headline"), 120), city = clean(fd.get("city"), 60), country = clean(fd.get("country"), 2).toUpperCase(); const phone = normPhone(clean(fd.get("phone"), 20));
  if (name.length < 2) back("Enter your name or business name."); if (headline.length < 10) back("Write a short headline of at least 10 characters, e.g. Home electrician, 8 years, same-day visits."); if (city.length < 2) back("Enter your city."); if (!isCountry(country)) back("Choose your country."); if (!isPhone(phone)) back("Enter your phone number with country code. It is shown only to people whose request you accept."); if (fd.get("agree") !== "on") back("Please confirm the rules.");
  const { data: c } = await db().from("ls_categories").select("slug").eq("slug", cat).eq("enabled", true).maybeSingle(); if (!c) back("Choose a service category.");
  const row = { display_name: name, category_slug: cat, headline, about: cleanLong(fd.get("about"), 1500) || null, city, state: clean(fd.get("state"), 60) || null, country, radius_km: Math.min(500, Math.max(1, Math.round(num(fd.get("radius_km")) || 10))), years_exp: (() => { const y = num(fd.get("years_exp")); return y == null ? null : Math.min(70, Math.max(0, Math.round(y))); })(), languages: list(fd.get("languages"), 8), phone, rate_note: clean(fd.get("rate_note"), 120) || null, updated_at: new Date().toISOString() };
  const { data: ex } = await db().from("ls_providers").select("id,status").eq("user_id", p.id).maybeSingle();
  let pid: string | null = ex?.id || null; let photoMsg = "";
  if (ex) { if (ex.status === "removed") back("This listing was removed by an administrator. Contact support."); const { error } = await db().from("ls_providers").update(row).eq("id", ex.id); if (error) back("Could not save. Please try again."); }
  else { const ins = await db().from("ls_providers").insert({ ...row, user_id: p.id, slug: `${slugify(name + " " + city) || "provider"}-${randomSuffix()}` }).select("id").single(); pid = ins.data?.id || null; const error = ins.error; if (error) back(/does not exist|schema cache/i.test(error.message) ? "The database has not been updated for Local Services yet. The site owner must run the latest SQL." : "Could not create the listing. Please try again."); await audit(p.id, "ls_provider_created", p.id, { cat }); }
  if (pid) {
    if (fd.get("remove_photo") === "on") await db().from("ls_providers").update({ photo_path: null }).eq("id", pid);
    const up = await uploadAdImage(fd.get("photo"), pid, "kv-portfolio");
    if (up.error) photoMsg = " Photo not saved: " + up.error;
    else if (up.path) { const { error: pe } = await db().from("ls_providers").update({ photo_path: up.path }).eq("id", pid); if (pe) photoMsg = /photo_path|schema cache/i.test(pe.message) ? " Photo not saved: the site owner must run SQL 17 once." : " Photo could not be saved."; }
  }
  revalidatePath("/local"); redirect("/local/dashboard?ok=" + encodeURIComponent((ex ? "Listing saved." : "You are listed. It is free and stays free.") + photoMsg));
}
export async function setListing(fd: FormData) {
  const p = await requireUser("/local/dashboard"); const to = clean(fd.get("to"), 10) === "paused" ? "paused" : "active"; await db().from("ls_providers").update({ status: to, updated_at: new Date().toISOString() }).eq("user_id", p.id).in("status", ["active", "paused"]); revalidatePath("/local"); go("/local/dashboard", to === "paused" ? "Listing paused. Nobody can find or contact you until you turn it back on." : "Listing is live.", true);
}
export async function sendRequest(fd: FormData) {
  const slug = clean(fd.get("slug"), 120), path = `/local/p/${slug}`; const p = await requireUser(path); const back = (m: string, ok = false): never => go(path, m, ok);
  if (!(await allow("ls_req", 15, 3600, p.id))) back("Too many requests. Try again in a while."); const msg = cleanLong(fd.get("message"), 600), city = clean(fd.get("city"), 60) || null; if (msg.length < 10) back("Describe the job in at least 10 characters.");
  const d = clean(fd.get("preferred_date"), 10); const date = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  const { data: pr } = await db().from("ls_providers").select("id,display_name").eq("slug", slug).maybeSingle(); if (!pr) redirect("/local");
  const { data } = await db().rpc("ls_request_create", { p_provider: pr.id, p_seeker: p.id, p_message: msg, p_city: city, p_date: date });
  if (!data?.ok) back(({ unavailable: "This provider is not taking requests right now.", own: "This is your own listing.", daily_limit: "You have reached today's limit of requests. Try again tomorrow.", managed: "This listing takes enquiries through Kivora. Use the enquiry form on the page.", already_open: "You already have an open request with this provider. See Your requests." } as Record<string, string>)[data?.error] || "Could not send the request.");
  await notify(data.provider_user, { title: "New service request", body: msg.slice(0, 120), href: "/local/dashboard", email: true }); redirect("/local/requests?ok=" + encodeURIComponent("Request sent. It is free. You will see their phone number here if they accept."));
}
export async function decideRequest(fd: FormData) {
  const p = await requireUser("/local/dashboard"); const id = clean(fd.get("id"), 40), to = clean(fd.get("to"), 12), reason = clean(fd.get("reason"), 200) || null, from = clean(fd.get("from"), 12) === "seeker" ? "/local/requests" : "/local/dashboard";
  if (!["accepted", "declined", "completed", "cancelled"].includes(to)) go(from, "Unknown action."); if (!(await allow("ls_set", 60, 3600, p.id))) go(from, "Too many actions.");
  const { data } = await db().rpc("ls_request_set", { p_req: id, p_user: p.id, p_to: to, p_reason: reason }); if (!data?.ok) { const { data: cur } = await db().from("ls_requests").select("status").eq("id", id).maybeSingle(); if (cur?.status === to) go(from, "Already updated.", true); go(from, cur ? `This request is already ${cur.status}. Refresh the page.` : "That request was not found."); } if (to === "completed" && data.seeker_id) { const target = data.seeker_id === p.id ? data.provider_user : data.seeker_id; if (target === data.seeker_id) await emailUser(data.seeker_id, { subject: `How did ${data.provider_name} do?`, body: "Your job was marked done. A short review helps other customers and rewards good work.", href: "/local/requests", cta: "Leave a review", kind: "notification" }); }
  revalidatePath(from); go(from, "Updated.", true);
}
export async function leaveReview(fd: FormData) {
  const p = await requireUser("/local/requests"); const id = clean(fd.get("id"), 40), rating = Math.round(num(fd.get("rating")) || 0); if (rating < 1 || rating > 5) go("/local/requests", "Choose 1 to 5 stars.");
  const { data: r } = await db().from("ls_requests").select("id,provider_id,seeker_id,status").eq("id", id).maybeSingle(); if (!r || r.seeker_id !== p.id || r.status !== "completed") go("/local/requests", "You can review only a job that was marked done.");
  const { error } = await db().from("ls_reviews").insert({ request_id: r.id, provider_id: r.provider_id, seeker_id: p.id, rating, comment: cleanLong(fd.get("comment"), 500) || null }); go("/local/requests", error ? "You already reviewed this job." : "Thank you. Your review is live.", !error);
}
export async function reportProvider(fd: FormData) {
  const slug = clean(fd.get("slug"), 120), path = `/local/p/${slug}`; const p = await requireUser(path); const reason = clean(fd.get("reason"), 300); if (reason.length < 5) go(path, "Tell us what is wrong.");
  const { data: pr } = await db().from("ls_providers").select("id").eq("slug", slug).maybeSingle(); if (!pr) redirect("/local"); const { error } = await db().from("ls_reports").insert({ provider_id: pr.id, reporter_id: p.id, reason }); go(path, error ? "You already reported this listing." : "Thanks. An administrator will look at it.", !error);
}
export async function sendChat(fd: FormData) {
  const id = clean(fd.get("id"), 40), path = `/local/chat/${id}`; const p = await requireUser(path); const body = cleanLong(fd.get("body"), 1000); if (!body) redirect(path);
  const { data } = await db().rpc("ls_message_send", { p_req: id, p_user: p.id, p_body: body }); if (!data?.ok) go(path, ({ closed: "This request is closed, so chat is switched off.", rate: "Too many messages. Slow down a little.", not_found: "Conversation not found." } as Record<string, string>)[data?.error] || "Could not send.");
  redirect(path);
}
export async function addPortfolio(fd: FormData) {
  const p = await requireUser("/local/dashboard"); const { data: pr } = await db().from("ls_providers").select("id,status").eq("user_id", p.id).maybeSingle(); if (!pr || pr.status === "removed") go("/local/dashboard", "Create your listing first.");
  if (!(await allow("ls_port", 30, 3600, p.id))) go("/local/dashboard", "Too many uploads. Try again later."); const { count } = await db().from("ls_portfolio").select("id", { count: "exact", head: true }).eq("provider_id", pr!.id); if ((count || 0) >= 12) go("/local/dashboard", "You can show up to 12 photos. Remove one to add another.");
  const up = await uploadAdImage(fd.get("image"), pr!.id, "kv-portfolio"); if (up.error || !up.path) go("/local/dashboard", up.error || "Choose a photo to upload.");
  await db().from("ls_portfolio").insert({ provider_id: pr!.id, path: up.path, caption: clean(fd.get("caption"), 140) || null }); revalidatePath("/local/dashboard"); go("/local/dashboard", "Photo added to your portfolio.", true);
}
export async function removePortfolio(fd: FormData) {
  const p = await requireUser("/local/dashboard"); const id = clean(fd.get("id"), 40); const { data: pr } = await db().from("ls_providers").select("id").eq("user_id", p.id).maybeSingle(); if (!pr) go("/local/dashboard", "Not found.");
  const { data: row } = await db().from("ls_portfolio").select("id,path").eq("id", id).eq("provider_id", pr!.id).maybeSingle(); if (row) { await db().from("ls_portfolio").delete().eq("id", row.id); await db().storage.from("kv-portfolio").remove([row.path]).catch(() => {}); } go("/local/dashboard", "Photo removed.", true);
}
export async function adminRemovePortfolio(fd: FormData) {
  const p = await requireUser("/admin"); if (!p.isAdmin) redirect("/"); const id = clean(fd.get("id"), 40), slug = clean(fd.get("slug"), 120); const { data: row } = await db().from("ls_portfolio").select("id,path").eq("id", id).maybeSingle(); if (row) { await db().from("ls_portfolio").delete().eq("id", row.id); await db().storage.from("kv-portfolio").remove([row.path]).catch(() => {}); await audit(p.id, "ls_portfolio_removed", row.id); } go(`/local/p/${slug}`, "Photo removed.", true);
}
/** Enquiry desk: anyone can ask Kivora to connect them with a professional. Goes to the Kivora team, who call or message back. Free. */
export async function sendEnquiry(fd: FormData) {
  const back = clean(fd.get("back"), 200); const path = back.startsWith("/local") ? back : "/local"; if (clean(fd.get("website_url"), 50)) redirect(path);
  if (!(await allow("ls_enq", 6, 3600))) go(path, "Too many enquiries from this connection. Try again later."); const name = clean(fd.get("name"), 80), phone = normPhone(clean(fd.get("phone"), 20)), message = cleanLong(fd.get("message"), 600), city = clean(fd.get("city"), 60), cat = clean(fd.get("category_slug"), 40), country = clean(fd.get("country"), 2).toUpperCase() || "IN"; const email = clean(fd.get("email"), 120).toLowerCase();
  if (name.length < 2) go(path, "Enter your name."); if (!isPhone(phone)) go(path, "Enter your phone number with country code so we can call you."); if (message.length < 10) go(path, "Describe what you need in at least 10 characters."); if (city.length < 2) go(path, "Enter your city."); if (!isCountry(country)) go(path, "Choose your country.");
  const { data: c } = cat ? await db().from("ls_categories").select("slug").eq("slug", cat).maybeSingle() : { data: null }; const provSlug = clean(fd.get("provider_slug"), 120); const { data: pr } = provSlug ? await db().from("ls_providers").select("id").eq("slug", provSlug).maybeSingle() : { data: null };
  const me = await (await import("@/lib/session")).getProfile().catch(() => null);
  const { error } = await db().from("ls_enquiries").insert({ user_id: me?.id || null, name, phone, email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null, category_slug: c?.slug || null, city, country, message, provider_id: pr?.id || null }); if (error) go(path, "Could not send your enquiry. Please try again.");
  try { const { adminEmails } = await import("@/lib/env"); const { data: ad } = await db().from("profiles").select("id").in("email", adminEmails()); await Promise.all((ad || []).map((a: any) => notify(a.id, { title: "New Local Services enquiry", body: `${city}: ${message.slice(0, 100)}`, href: "/admin/local", email: true }))); } catch {}
  go(path, "Thank you. The Kivora team will contact you on the phone number you gave. It is free.", true);
}
