"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, myOrgs } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean, cleanLong, slugify, randomSuffix } from "@/lib/format";
import { isCountry } from "@/lib/world";
import { safeUrl } from "@/lib/ads";
import { PRESS_CATS, words } from "@/lib/press";
import { audit, notify } from "@/lib/notify";
import { uploadAdImage } from "@/lib/ads";
const go = (path: string, msg: string, ok = false): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${ok ? "ok" : "e"}=${encodeURIComponent(msg)}`);
export async function submitRelease(fd: FormData) {
  const plan = clean(fd.get("plan"), 30), me = await requireUser(`/press/submit?plan=${plan}`); const back = (m: string): never => go(`/press/submit?plan=${encodeURIComponent(plan)}`, m);
  if (!(await allow("press_sub", 8, 86400, me.id))) back("Too many submissions today. Try again tomorrow.");
  const { data: pl } = await db().from("press_plans").select("code,max_words,max_images,active").eq("code", plan).maybeSingle(); if (!pl || !pl.active) back("That plan is not available. Choose another.");
  const title = clean(fd.get("title"), 140), summary = clean(fd.get("summary"), 300), body = cleanLong(fd.get("body"), 30000), org = clean(fd.get("org_name"), 100), cat = clean(fd.get("category"), 20), email = clean(fd.get("contact_email"), 120).toLowerCase(), cc = clean(fd.get("country"), 2).toUpperCase(); const web = clean(fd.get("website"), 200); const cname = clean(fd.get("contact_name"), 80);
  if (title.length < 10) back("Write a headline of at least 10 characters."); if (summary.length < 30) back("Write a summary of at least 30 characters. It appears in search and when shared."); if (words(body) < 60) back("The release body needs at least 60 words."); if (words(body) > pl!.max_words) back(`This plan allows up to ${pl!.max_words} words. Yours has ${words(body)}.`);
  if (org.length < 2) back("Enter the organisation name."); if (cname.length < 2) back("Enter the name of the editorial contact person."); if (!PRESS_CATS.some((c) => c[0] === cat)) back("Choose a category."); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back("Enter a contact email for the editorial team."); if (cc && !isCountry(cc)) back("Choose a valid country."); const site = web ? safeUrl(web) : null; if (web && !site) back("Enter the website as a full address starting with https://.");
  if (fd.get("agree") !== "on") back("Please confirm you are authorised to publish this and that it follows the editorial rules.");
  const files = ["img1", "img2", "img3", "img4", "img5"].map((k) => fd.get(k)).filter((f) => f && typeof f !== "string" && (f as File).size > 0); const maxImg = Number((pl as any).max_images) || 0;
  if (files.length > maxImg) back(maxImg === 0 ? "The free package is text only. Choose a paid package to add images." : `This package allows up to ${maxImg} image${maxImg > 1 ? "s" : ""}. You added ${files.length}.`);
  const images: string[] = []; for (const f of files) { const up = await uploadAdImage(f, `press/${me.id}`, "kv-press"); if (up.error) back(up.error); if (up.path) images.push(up.path); }
  const orgs = await myOrgs(me.id).catch(() => []); const orgId = clean(fd.get("org_id"), 40); const org_id = orgs.find((o: any) => o.id === orgId)?.id || null;
  const { data } = await db().rpc("press_create", { p_user: me.id, p_org: org_id, p_plan: plan, p_code: clean(fd.get("coupon"), 24), p_f: { slug: `${slugify(title) || "release"}-${randomSuffix()}`, title, summary, body, org_name: org, website: site || "", category: cat, city: clean(fd.get("city"), 60), country: cc, contact_email: email } });
  if (!data?.ok) back(({ plan_unavailable: "That plan is not available.", limit_reached: `You have used this plan's limit of ${data?.limit} per month. Choose a paid plan or try next month.`, coupon_invalid: "That coupon code is not valid for this plan, has expired or was already used.", coupon_not_needed: "The free plan does not need a coupon." } as Record<string, string>)[data?.error] || "Could not submit. Please try again.");
  if (images.length) await db().from("press_releases").update({ images }).eq("id", data.id);
  await db().from("press_releases").update({ contact_name: cname }).eq("id", data.id);
  await audit(me.id, "press_submitted", data.id, { plan }); redirect(`/press/mine/${data.id}?ok=` + encodeURIComponent(data.status === "awaiting_payment" ? "Saved. Pay to send it for editorial review." : "Submitted. We review every release by hand."));
}
export async function withdrawRelease(fd: FormData) {
  const me = await requireUser("/press/mine"); const id = clean(fd.get("id"), 40);
  const { data } = await db().from("press_releases").update({ status: "withdrawn", updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", me.id).in("status", ["awaiting_payment", "pending"]).eq("paid", false).select("id");
  go(`/press/mine/${id}`, data?.length ? "Withdrawn." : "Only unpaid releases can be withdrawn here. For a paid release, contact support.", !!data?.length);
}
