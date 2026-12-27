"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { clean, num } from "@/lib/format";
import { notifyOrg, notify, audit } from "@/lib/notify";
const bounce = (path: string, msg: string, ok = false): never => redirect(`${path}?${ok ? "ok" : "e"}=${encodeURIComponent(msg)}`);
export async function approveOrg(fd: FormData) { fd.set("act", "verify"); return verifyOrg(fd); }
export async function rejectOrg(fd: FormData) { fd.set("act", "reject"); return verifyOrg(fd); }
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

/* ---------- Imported listings: every row needs a real source record. Nothing is invented here. ---------- */
function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((c) => c.trim())) rows.push(row); row = []; }
    else cell += ch; }
  row.push(cell); if (row.some((c) => c.trim())) rows.push(row); return rows;
}
const httpsUrl = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : null; } catch { return null; } };
const ETYPES = ["full_time", "part_time", "contract", "temporary", "freelance", "internship", "apprenticeship"], WMODES = ["onsite", "remote", "hybrid"], PER = ["hour", "day", "week", "month", "year"];
export async function importJobs(fd: FormData) {
  const a = await requireAdmin(); const text = String(fd.get("csv") || "").slice(0, 600000); const batch = clean(fd.get("batch"), 60) || `batch-${Date.now()}`;
  const grid = parseCsv(text); if (grid.length < 2) bounce("/admin/imports", "Paste a CSV with a header row and at least one job.");
  if (grid.length > 201) bounce("/admin/imports", "Maximum 200 jobs per import. Split the file.");
  const head = grid[0].map((h) => h.trim().toLowerCase()); const need = ["employer_name", "title", "country", "category", "employment_type", "work_mode", "description", "published_date", "source_name", "source_url", "apply_url"];
  const miss = need.filter((n) => !head.includes(n)); if (miss.length) bounce("/admin/imports", `Missing columns: ${miss.join(", ")}`);
  const { isCountry, isCurrency, isTimezone, toMinor } = await import("@/lib/world"); const { slugify, randomSuffix } = await import("@/lib/format");
  const { data: cats } = await db().from("categories").select("id,slug,name"); const catBy = (v: string) => (cats || []).find((c: any) => c.slug === v.toLowerCase() || c.name.toLowerCase() === v.toLowerCase());
  const now = new Date(), today = now.toISOString().slice(0, 10); const ok: number[] = [], bad: string[] = []; const orgCache = new Map<string, string>();
  for (let r = 1; r < grid.length; r++) {
    const g = (k: string) => { const i = head.indexOf(k); return i < 0 ? "" : (grid[r][i] || "").trim(); }; const line = r + 1;
    const fail = (m: string) => { bad.push(`Row ${line}: ${m}`); };
    const employer = g("employer_name").slice(0, 120), title = g("title").slice(0, 140), country = g("country").toUpperCase(), cat = catBy(g("category")), et = g("employment_type").toLowerCase(), wm = g("work_mode").toLowerCase();
    const desc = g("description").slice(0, 8000), pub = g("published_date"), srcName = g("source_name").slice(0, 80), srcUrl = httpsUrl(g("source_url")), applyUrl = httpsUrl(g("apply_url"));
    if (!employer || !title) { fail("employer_name and title are required"); continue; } if (!isCountry(country)) { fail("country must be a 2-letter ISO code"); continue; } if (!cat) { fail(`unknown category "${g("category")}"`); continue; }
    if (!ETYPES.includes(et)) { fail(`employment_type must be one of ${ETYPES.join("/")}`); continue; } if (!WMODES.includes(wm)) { fail(`work_mode must be one of ${WMODES.join("/")}`); continue; }
    if (desc.length < 80) { fail("description is too short (80+ characters of real text)"); continue; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pub) || isNaN(Date.parse(pub))) { fail("published_date must be YYYY-MM-DD (the real publication date)"); continue; } if (pub > today) { fail("published_date is in the future"); continue; }
    if (!srcName || !srcUrl || !applyUrl) { fail("source_name, source_url and apply_url are required and must be real links"); continue; }
    const dl = g("deadline"); if (dl && (!/^\d{4}-\d{2}-\d{2}$/.test(dl) || isNaN(Date.parse(dl)))) { fail("deadline must be YYYY-MM-DD"); continue; }
    const cur = g("currency").toUpperCase(), smin = num(g("salary_min") || null), smax = num(g("salary_max") || null);
    if ((smin != null || smax != null) && !isCurrency(cur)) { fail("salary given without a valid currency"); continue; } const per = g("salary_period").toLowerCase(); if ((smin != null || smax != null) && !PER.includes(per)) { fail("salary_period must be hour/day/week/month/year"); continue; }
    const tz = g("timezone"); if (tz && !isTimezone(tz)) { fail("invalid timezone"); continue; }
    const st = (g("status") || "open").toLowerCase(); if (!["open", "closed", "filled", "expired"].includes(st)) { fail("status must be open/closed/filled/expired"); continue; }
    const closedByDate = dl && dl < today; const status = st === "open" ? (closedByDate ? "expired" : "published") : st === "filled" ? "filled" : st === "closed" ? "closed" : "expired";
    const okey = (employer + "|" + country).toLowerCase(); let orgId = orgCache.get(okey);
    if (!orgId) { const { data: ex } = await db().from("organisations").select("id").eq("name", employer).eq("country", country).eq("claimed", false).maybeSingle();
      if (ex) orgId = ex.id; else { const { data: no, error: oe } = await db().from("organisations").insert({ kind: "employer", name: employer, slug: slugify(employer) + "-" + randomSuffix(), owner_id: a.id, country, claimed: false, verification_status: "unverified", website: httpsUrl(g("employer_website")) || null, trial_posts_total: 0 }).select("id").single(); if (oe || !no) { fail("could not create the employer record"); continue; } orgId = no.id; }
      orgCache.set(okey, orgId as string); }
    const pubAt = new Date(pub + "T09:00:00Z").toISOString(); const exp = dl ? new Date(dl + "T23:59:59Z").toISOString() : new Date(Date.parse(pubAt) + 45 * 864e5).toISOString();
    const row: any = { org_id: orgId, posted_by: a.id, slug: slugify(title) + "-" + randomSuffix(), title, category_id: cat.id, description: desc, requirements: g("requirements").slice(0, 4000) || null, experience_level: g("experience_level").slice(0, 40) || null, employment_type: et, work_mode: wm,
      salary_min_paise: toMinor(smin, cur || "USD"), salary_max_paise: toMinor(smax, cur || "USD"), currency: smin != null || smax != null ? cur : null, salary_period: smin != null || smax != null ? per : null, deadline: dl || null,
      city: g("city").slice(0, 80) || null, state: g("state").slice(0, 80) || null, country, timezone: tz || null, language: g("language").slice(0, 12) || null,
      source_type: "imported", source_name: srcName, source_url: srcUrl, apply_mode: "external", apply_url: applyUrl, original_published_at: pubAt, published_at: pubAt, expires_at: exp, status, imported_at: now.toISOString(), import_batch: batch, source_verified_at: null };
    const { error } = await db().from("jobs").insert(row);
    if (error) { fail(/duplicate|unique/i.test(error.message) ? "this source_url is already imported" : "database rejected the row: " + error.message.slice(0, 80)); continue; } ok.push(line);
  }
  await audit(a.id, "jobs_imported", batch, { imported: ok.length, rejected: bad.length });
  revalidatePath("/jobs"); revalidatePath("/admin/imports");
  const msg = `Imported ${ok.length} job(s), rejected ${bad.length}.` + (bad.length ? " " + bad.slice(0, 6).join(" | ") : "");
  bounce("/admin/imports", msg, ok.length > 0 && bad.length === 0);
}
export async function markSourceChecked(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40);
  const { error } = await db().from("jobs").update({ source_verified_at: new Date().toISOString(), source_verified_by: a.id }).eq("id", id).eq("source_type", "imported"); if (error) bounce("/admin/imports", "Could not update.");
  await audit(a.id, "source_checked", id, {}); revalidatePath("/admin/imports"); bounce("/admin/imports", "Source marked as checked.", true);
}
export async function removeImported(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40);
  const { error } = await db().from("jobs").update({ status: "closed", updated_at: new Date().toISOString() }).eq("id", id).eq("source_type", "imported"); if (error) bounce("/admin/imports", "Could not update.");
  await audit(a.id, "imported_closed", id, {}); revalidatePath("/jobs"); bounce("/admin/imports", "Listing closed.", true);
}

export async function syncFeed(fd: FormData) {
  const a = await requireAdmin(); const { syncAdzuna, ADZUNA_COUNTRIES } = await import("@/lib/feeds");
  const which = clean(fd.get("country"), 4).toLowerCase(); const pages = Math.max(1, Math.min(10, Math.round(num(fd.get("pages")) || 1))); const list = which === "all" ? Object.keys(ADZUNA_COUNTRIES) : [which];
  const t0 = Date.now(); const lines: string[] = []; let err = "";
  for (const c of list) { if (Date.now() - t0 > 40000) { lines.push(`${c.toUpperCase()}: skipped (time), run again`); continue; } const r = await syncAdzuna(a.id, c, c === "in" ? pages : Math.min(pages, 4)); lines.push(`${c.toUpperCase()}: +${r.added} new, ${r.duplicates} already had, ${r.skipped} skipped${r.why ? " [" + r.why + "]" : ""}`); if (r.error) { err = r.error; if (/not set|answered/.test(r.error)) break; } }
  await audit(a.id, "feed_sync", "adzuna", { lines }); revalidatePath("/jobs"); revalidatePath("/admin/imports");
  bounce("/admin/imports", lines.join(" | ") + (err ? " | " + err : ""), !err);
}

export async function saveTax(fd: FormData) {
  const a = await requireAdmin(); const rate = Math.max(0, Math.min(40, Number(fd.get("rate")) || 0));
  const value = { enabled: fd.get("enabled") === "on", rate_percent: rate, inclusive: fd.get("inclusive") === "on", gstin: clean(fd.get("gstin"), 20), legal_name: clean(fd.get("legal_name"), 120), address: clean(fd.get("address"), 240) };
  if (value.enabled && (!value.gstin || !value.legal_name)) bounce("/admin/payments", "To charge GST, enter your GSTIN and legal business name.");
  const { error } = await db().from("settings").upsert({ key: "tax", value }); if (error) bounce("/admin/payments", "Could not save.");
  await audit(a.id, "tax_settings_saved", "tax", value); revalidatePath("/admin/payments"); bounce("/admin/payments", "Saved.", true);
}

/** Campaign review. Every action is checked on the server (requireAdmin) and goes through the database's allowed-transition rules. */
export async function reviewCampaign(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 12), note = clean(fd.get("note"), 300) || null;
  const to = ({ approve: "approved", reject: "rejected", changes: "changes_requested", pause: "paused", resume: "approved", cancel: "cancelled" } as Record<string, string>)[act]; if (!to) bounce("/admin/ads", "Unknown action.");
  const { data } = await db().rpc("campaign_set_status", { p_campaign: id, p_to: to, p_actor: a.id, p_kind: "admin", p_note: note });
  if (!data?.ok) bounce("/admin/ads", data?.error === "note_required" ? "A reason is required for this action." : "That action is not allowed for this campaign's current state.");
  await audit(a.id, "campaign_" + to, id, { note }); const { data: c } = await db().from("campaigns").select("name,advertiser:kv_advertisers(user_id)").eq("id", id).maybeSingle();
  const msg: Record<string, string> = { approved: "Your campaign is approved. It will run on its start date.", rejected: "Your campaign was not approved.", changes_requested: "Changes are needed before your campaign can run.", paused: "Your campaign was paused by Kivora.", cancelled: "Your campaign was cancelled by Kivora." };
  await notify(c?.advertiser?.user_id, { title: msg[to] || "Campaign updated", body: note || c?.name, href: `/advertise/campaigns/${id}`, email: true }); revalidatePath("/admin/ads"); bounce("/admin/ads", "Done.", true);
}
export async function savePlacement(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40); const price = Math.round((num(fd.get("price")) || 0) * 100); const min = Math.floor(num(fd.get("min")) || 0), max = Math.floor(num(fd.get("max")) || 0), cap = Math.floor(num(fd.get("cap")) || 0);
  if (price < 100 || min < 1 || max < min || cap < 1) bounce("/admin/ads", "Check the numbers: price at least 1, minimum days 1 or more, maximum not below minimum, slots 1 or more.");
  const { error } = await db().from("ad_placements").update({ price_per_day_paise: price, min_days: min, max_days: max, max_concurrent: cap, enabled: fd.get("enabled") === "on", updated_at: new Date().toISOString() }).eq("id", id); if (error) bounce("/admin/ads", "Could not save.");
  await audit(a.id, "ad_placement_saved", id, { price, min, max, cap }); bounce("/admin/ads", "Placement saved. Existing campaigns keep the price they were quoted.", true);
}
export async function saveAdSettings(fd: FormData) {
  const a = await requireAdmin(); const pct = Math.max(0, Math.min(90, num(fd.get("discount_pct")) || 0)); const value = { enabled: fd.get("enabled") === "on", discount_pct: pct, discount_label: clean(fd.get("discount_label"), 60), policy_url: "/advertising-policy" };
  await db().from("settings").upsert({ key: "ads", value, updated_at: new Date().toISOString() }, { onConflict: "key" }); await audit(a.id, "ad_settings_saved", "ads", value); bounce("/admin/ads", "Saved.", true);
}
export async function setAdvertiserStatus(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 10), note = clean(fd.get("note"), 300) || null;
  if (act === "suspend" && !note) bounce("/admin/ads", "Give a reason when suspending.");
  const patch = act === "suspend" ? { status: "suspended", status_note: note } : act === "restore" ? { status: "active", status_note: null } : act === "verify" ? { verified: true } : { verified: false };
  const { error } = await db().from("advertisers").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id); if (error) bounce("/admin/ads", "Could not update."); await audit(a.id, "advertiser_" + act, id, { note }); revalidatePath("/admin/ads"); bounce("/admin/ads", "Done.", true);
}

/** Verify or reject many organisations at once. Organisations with a fraud flag, imported (unclaimed) ones, and ones already in that state are skipped on purpose: those need individual review. */
export async function bulkOrgs(fd: FormData) {
  const a = await requireAdmin(); const act = clean(fd.get("act"), 10), note = clean(fd.get("note"), 300) || null; const ids = Array.from(new Set(fd.getAll("ids").map((x) => clean(x as string, 40)).filter(Boolean))).slice(0, 200);
  if (!ids.length) bounce("/admin/orgs", "Tick at least one organisation first. Only registered organisations can be ticked."); if (!["verify", "reject"].includes(act)) bounce("/admin/orgs", "Unknown action."); if (act === "reject" && !note) bounce("/admin/orgs", "Give a reason when rejecting.");
  const { data: orgs } = await db().from("organisations").select("id,verification_status,claimed").in("id", ids); const { data: fr } = await db().from("fraud_signals").select("org_id").in("org_id", ids); const flagged = new Set((fr || []).map((f: any) => f.org_id));
  const target = (orgs || []).filter((o: any) => o.claimed !== false && !flagged.has(o.id) && o.verification_status !== (act === "verify" ? "verified" : "rejected")); const skipped = ids.length - target.length;
  if (!target.length) bounce("/admin/orgs", `Nothing changed: ${skipped} skipped (already in that state, flagged, or imported).`);
  const now = new Date().toISOString(); const patch = act === "verify" ? { verification_status: "verified", verified_at: now, verification_note: note } : { verification_status: "rejected", verification_note: note };
  const { error } = await db().from("organisations").update(patch).in("id", target.map((o: any) => o.id)); if (error) bounce("/admin/orgs", "Could not update.");
  await audit(a.id, act === "verify" ? "orgs_bulk_verified" : "orgs_bulk_rejected", "bulk", { count: target.length, ids: target.map((o: any) => o.id), note });
  await Promise.all(target.map((o: any) => notifyOrg(o.id, { title: act === "verify" ? "Your organisation is verified" : "Verification not approved", body: note || undefined, href: "/org/settings", email: true })));
  revalidatePath("/admin/orgs"); bounce("/admin/orgs", `${target.length} ${act === "verify" ? "verified" : "rejected"}${skipped ? `, ${skipped} skipped (already in that state, flagged, or imported)` : ""}.`, true);
}

export async function decideClaim(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 10), note = clean(fd.get("note"), 300) || null;
  if (act === "approve") { const { data } = await db().rpc("approve_claim", { p_claim: id, p_admin: a.id }); if (!data?.ok) bounce("/admin/claims", data?.error === "already_claimed" ? "That company was already claimed." : "That claim can no longer be approved."); await notify(data.user_id, { title: `You now manage ${data.org} on Kivora`, body: "Complete verification in Organisation settings to start posting.", href: "/org/settings", email: true }); revalidatePath("/admin/claims"); bounce("/admin/claims", "Approved. The company is handed over, still unverified.", true); }
  if (act !== "reject") bounce("/admin/claims", "Unknown action."); if (!note) bounce("/admin/claims", "Give a reason when rejecting.");
  const { data } = await db().from("org_claims").update({ status: "rejected", review_note: note, reviewed_by: a.id, reviewed_at: new Date().toISOString() }).eq("id", id).eq("status", "pending").select("user_id"); if (!data?.length) bounce("/admin/claims", "That claim can no longer be changed.");
  await notify(data[0].user_id, { title: "Your company claim was not approved", body: note || undefined, href: "/hire", email: true }); await audit(a.id, "claim_rejected", id, { note }); revalidatePath("/admin/claims"); bounce("/admin/claims", "Rejected.", true);
}

export async function adminProvider(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 12), note = clean(fd.get("note"), 300) || null;
  const { data: p } = await db().from("ls_providers").select("id,user_id,display_name").eq("id", id).maybeSingle(); if (!p) bounce("/admin/local", "Provider not found.");
  if (act === "pin_on" || act === "pin_off") { await db().from("ls_providers").update({ pin_rank: act === "pin_on" ? 10 : 0 }).eq("id", id); await audit(a.id, "ls_" + act, id); revalidatePath("/local"); revalidatePath("/local/search"); bounce("/admin/local", act === "pin_on" ? "Listing moved to the top of search results." : "Listing back in normal order.", true); }
  if (act === "badge_on" || act === "badge_off") { await db().from("ls_providers").update({ badge: act === "badge_on" ? "checked" : null }).eq("id", id); await audit(a.id, "ls_" + act, id); bounce("/admin/local", act === "badge_on" ? "Checked badge added (free)." : "Badge removed.", true); }
  if (!["active", "paused", "removed"].includes(act)) bounce("/admin/local", "Unknown action."); if (act === "removed" && !note) bounce("/admin/local", "Give a reason when removing a listing.");
  await db().from("ls_providers").update({ status: act, admin_note: note, updated_at: new Date().toISOString() }).eq("id", id); await audit(a.id, "ls_provider_" + act, id, { note });
  if (act !== "active") await notify(p.user_id, { title: act === "removed" ? "Your Local Services listing was removed" : "Your Local Services listing was paused", body: note || undefined, href: "/local/dashboard", email: true }); revalidatePath("/admin/local"); bounce("/admin/local", "Updated.", true);
}
export async function resolveLsReport(fd: FormData) { const a = await requireAdmin(); await db().from("ls_reports").update({ status: "resolved" }).eq("id", clean(fd.get("id"), 40)); await audit(a.id, "ls_report_resolved", clean(fd.get("id"), 40)); revalidatePath("/admin/local"); bounce("/admin/local", "Report closed.", true); }
export async function hideReview(fd: FormData) { const a = await requireAdmin(); const id = clean(fd.get("id"), 40); await db().from("ls_reviews").update({ status: "hidden" }).eq("id", id); await audit(a.id, "ls_review_hidden", id); bounce("/admin/local", "Review hidden.", true); }

export async function enquiryStatus(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), to = clean(fd.get("to"), 10); if (!["new", "contacted", "closed"].includes(to)) bounce("/admin/local", "Unknown status.");
  await db().from("ls_enquiries").update({ status: to, admin_note: clean(fd.get("note"), 300) || null }).eq("id", id); await audit(a.id, "ls_enquiry_" + to, id); revalidatePath("/admin/local"); bounce("/admin/local", "Updated.", true);
}
async function managedRow(adminId: string, f: { name: string; cat: string; city: string; phone: string; headline: string; years: number | null; state?: string; country: string; about?: string; slug: string }) {
  return db().from("ls_providers").insert({ user_id: adminId, managed: true, slug: f.slug, display_name: f.name, category_slug: f.cat, headline: f.headline, about: f.about || null, city: f.city, state: f.state || null, country: f.country, years_exp: f.years, phone: f.phone, languages: [] });
}
export async function addManaged(fd: FormData) {
  const a = await requireAdmin(); if (fd.get("consent") !== "on") bounce("/admin/local", "Confirm you have this professional's permission to list them."); const { slugify, randomSuffix, isPhone, normPhone } = await import("@/lib/format"); const { isCountry } = await import("@/lib/world");
  const name = clean(fd.get("name"), 60), cat = clean(fd.get("category_slug"), 40), city = clean(fd.get("city"), 60), phone = normPhone(clean(fd.get("phone"), 20)), headline = clean(fd.get("headline"), 120), country = clean(fd.get("country"), 2).toUpperCase() || "IN"; const y = num(fd.get("years_exp"));
  if (name.length < 2 || headline.length < 10 || city.length < 2 || !isPhone(phone) || !isCountry(country)) bounce("/admin/local", "Name, headline (10+ characters), city, country and a valid phone with country code are required.");
  const { error } = await managedRow(a.id, { name, cat, city, phone, headline, years: y == null ? null : Math.round(y), state: clean(fd.get("state"), 60), country, about: clean(fd.get("about"), 1500), slug: `${slugify(name + " " + city) || "provider"}-${randomSuffix()}` }); if (error) bounce("/admin/local", "Could not add. Check the category."); await audit(a.id, "ls_managed_added", name); revalidatePath("/local"); bounce("/admin/local", "Added. Open the listing to upload work photos.", true);
}
/** Paste one professional per line: name, category, city, phone, years, headline. Only for people who agreed to be listed. */
export async function importManaged(fd: FormData) {
  const a = await requireAdmin(); if (fd.get("consent") !== "on") bounce("/admin/local", "Confirm you have each professional's permission to list them."); const { slugify, randomSuffix, isPhone, normPhone } = await import("@/lib/format"); const { isCountry } = await import("@/lib/world");
  const country = clean(fd.get("country"), 2).toUpperCase() || "IN"; if (!isCountry(country)) bounce("/admin/local", "Choose a country."); const { data: cats } = await db().from("ls_categories").select("slug,name"); const lines = String(fd.get("rows") || "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 100); let ok = 0; const bad: string[] = [];
  for (const [i, l] of lines.entries()) { const p = l.split(",").map((x) => x.trim()); const [name, c, city, ph, yrs, ...rest] = p; const catRow = (cats || []).find((x: any) => x.slug === (c || "").toLowerCase() || x.name.toLowerCase() === (c || "").toLowerCase()); const phone = normPhone(ph || ""); const headline = rest.join(", ").slice(0, 120); const y = yrs ? Number(yrs) : NaN;
    if (!name || name.length < 2 || !catRow || !city || !isPhone(phone) || headline.length < 10) { bad.push(String(i + 1)); continue; } const { error } = await managedRow(a.id, { name: name.slice(0, 60), cat: catRow.slug, city: city.slice(0, 60), phone, headline, years: Number.isFinite(y) ? Math.min(70, Math.max(0, Math.round(y))) : null, country, slug: `${slugify(name + " " + city) || "provider"}-${randomSuffix()}` }); if (error) bad.push(String(i + 1)); else ok++; }
  await audit(a.id, "ls_managed_import", String(ok), { bad }); revalidatePath("/local"); bounce("/admin/local", `${ok} added.${bad.length ? ` Lines not added (check category, phone, headline): ${bad.slice(0, 20).join(", ")}.` : ""}`, ok > 0);
}
export async function adminAddPortfolio(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40); const { count } = await db().from("ls_portfolio").select("id", { count: "exact", head: true }).eq("provider_id", id); if ((count || 0) >= 12) bounce("/admin/local", "That listing already has 12 photos.");
  const { uploadAdImage } = await import("@/lib/ads"); const up = await uploadAdImage(fd.get("image"), id, "kv-portfolio"); if (up.error || !up.path) bounce("/admin/local", up.error || "Choose a photo."); await db().from("ls_portfolio").insert({ provider_id: id, path: up.path, caption: clean(fd.get("caption"), 140) || null }); await audit(a.id, "ls_portfolio_added", id); bounce("/admin/local", "Photo added.", true);
}
