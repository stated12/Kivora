import { db } from "./db";
import { slugify, randomSuffix } from "./format";
import { toMinor } from "./world";
/** Licensed feed connector (Adzuna). Real listings only, with their real dates and links back to the source. Needs ADZUNA_APP_ID and ADZUNA_APP_KEY. */
export const ADZUNA_COUNTRIES: Record<string, { name: string; cur: string }> = { in: { name: "India", cur: "INR" }, gb: { name: "United Kingdom", cur: "GBP" }, us: { name: "United States", cur: "USD" }, au: { name: "Australia", cur: "AUD" }, ca: { name: "Canada", cur: "CAD" }, de: { name: "Germany", cur: "EUR" }, fr: { name: "France", cur: "EUR" }, nl: { name: "Netherlands", cur: "EUR" }, pl: { name: "Poland", cur: "PLN" }, sg: { name: "Singapore", cur: "SGD" }, za: { name: "South Africa", cur: "ZAR" }, nz: { name: "New Zealand", cur: "NZD" }, br: { name: "Brazil", cur: "BRL" }, it: { name: "Italy", cur: "EUR" }, es: { name: "Spain", cur: "EUR" }, at: { name: "Austria", cur: "EUR" }, ch: { name: "Switzerland", cur: "CHF" }, mx: { name: "Mexico", cur: "MXN" }, be: { name: "Belgium", cur: "EUR" } };
const CAT: [RegExp, string][] = [[/it-|software|tech/, "it-software"], [/engineer|scientific|energy/, "engineering"], [/account|financ|bank/, "finance-accounting"], [/health|nurs|medical|care/, "healthcare"], [/teach|educat|graduate/, "education-training"], [/sales|retail/, "retail-sales"], [/hospitality|catering|travel/, "hospitality-food"], [/logistic|warehouse|transport/, "driving-logistics"], [/trade|construction|maintenance|property/, "construction-trades"], [/manufactur/, "manufacturing-production"], [/admin|hr-|human|consult/, "administration-office"], [/legal/, "legal-compliance"], [/marketing|advertis|pr-|creative|design/, "marketing-media"], [/customer/, "customer-support"], [/clean|domestic|security/, "security-housekeeping"], [/charity|social/, "other"]];
const catSlug = (tag: string) => (CAT.find(([r]) => r.test((tag || "").toLowerCase())) || [null, "other"])[1];
export type SyncResult = { fetched: number; added: number; duplicates: number; skipped: number; error?: string; why?: string };
export async function syncAdzuna(adminId: string, country: string, pages: number, what = ""): Promise<SyncResult> {
  const id = process.env.ADZUNA_APP_ID, key = process.env.ADZUNA_APP_KEY; const res: SyncResult = { fetched: 0, added: 0, duplicates: 0, skipped: 0 };
  if (!id || !key) return { ...res, error: "ADZUNA_APP_ID and ADZUNA_APP_KEY are not set in Vercel." };
  const meta = ADZUNA_COUNTRIES[country]; if (!meta) return { ...res, error: "Unsupported country." };
  const iso = country.toUpperCase(); const now = Date.now(); const raw: any[] = [];
  for (let p = 1; p <= Math.min(pages, 10); p++) {
    const u = `https://api.adzuna.com/v1/api/jobs/${country}/search/${p}?app_id=${encodeURIComponent(id)}&app_key=${encodeURIComponent(key)}&results_per_page=50&sort_by=date&content-type=application/json${what ? "&what=" + encodeURIComponent(what) : ""}`;
    try { const r = await fetch(u, { cache: "no-store" }); if (!r.ok) return { ...res, error: `Adzuna answered ${r.status}. Check the keys and your plan limits.` }; const j: any = await r.json(); const rows = Array.isArray(j.results) ? j.results : []; raw.push(...rows); if (rows.length < 50) break; } catch { return { ...res, error: "Could not reach Adzuna." }; }
  }
  res.fetched = raw.length; const recs: any[] = []; const why: Record<string, number> = {}; const sk = (k: string) => { res.skipped++; why[k] = (why[k] || 0) + 1; }; let newest = 0, oldest = Infinity;
  for (const r of raw) {
    const title = String(r.title || "").replace(/<[^>]+>/g, "").trim().slice(0, 140), company = String(r.company?.display_name || "").trim().slice(0, 120), url = String(r.redirect_url || ""), created0 = Date.parse(r.created || ""), created = Number.isFinite(created0) && created0 > now && created0 - now < 2 * 864e5 ? now : created0; // timestamps a few hours ahead (time-zone skew) are capped at now
    const desc = String(r.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 8000);
    if (Number.isFinite(created)) { newest = Math.max(newest, created); oldest = Math.min(oldest, created); }
    if (!title) { sk("no title"); continue; } if (!company) { sk("no company name"); continue; } if (!/^https?:\/\//.test(url)) { sk("no link"); continue; } if (!Number.isFinite(created) || created > now) { sk("bad date"); continue; } if (desc.length < 80) { sk("description under 80 chars"); continue; }
    if (now - created > 45 * 864e5) { sk("older than 45 days"); continue; } // older than 45 days: not treated as live
    const pred = String(r.salary_is_predicted) === "1"; const smin = !pred && Number(r.salary_min) > 0 ? Number(r.salary_min) : null, smax = !pred && Number(r.salary_max) > 0 ? Number(r.salary_max) : null;
    const loc = r.location?.area || []; const city = Array.isArray(loc) && loc.length ? String(loc[loc.length - 1]) : String(r.location?.display_name || "").split(",")[0];
    recs.push({ company, row: { title, description: desc + "\n\n(Short summary from the source. The full description is on the source site.)", category_slug: catSlug(String(r.category?.tag || r.category?.label || "")), employment_type: r.contract_time === "part_time" ? "part_time" : r.contract_type === "contract" ? "contract" : "full_time", work_mode: /\bremote\b/i.test(title) ? "remote" : null,
      salary_min_paise: smin != null ? toMinor(smin, meta.cur) : null, salary_max_paise: smax != null ? toMinor(smax, meta.cur) : null, currency: smin != null || smax != null ? meta.cur : null, salary_period: smin != null || smax != null ? "year" : null,
      city: city.slice(0, 80) || null, state: String(loc[1] || "").slice(0, 80) || null, country: iso, lat: Number.isFinite(Number(r.latitude)) && Number(r.latitude) ? Number(r.latitude) : null, lng: Number.isFinite(Number(r.longitude)) && Number(r.longitude) ? Number(r.longitude) : null,
      source_type: "imported", source_name: "Adzuna", source_url: url, apply_mode: "external", apply_url: url, original_published_at: new Date(created).toISOString(), published_at: new Date(created).toISOString(), expires_at: new Date(created + 45 * 864e5).toISOString(), status: "published", imported_at: new Date().toISOString(), import_batch: `adzuna-${country}-${new Date().toISOString().slice(0, 10)}` } });
  }
  res.why = Object.entries(why).map(([k, n]) => `${k}: ${n}`).join(", ") + (Number.isFinite(oldest) ? ` (newest listing ${new Date(newest).toISOString().slice(0, 10)}, oldest ${new Date(oldest).toISOString().slice(0, 10)})` : "");
  if (!recs.length) return res;
  const urls = recs.map((x) => x.row.source_url); const have = new Set<string>();
  for (let i = 0; i < urls.length; i += 50) { const { data } = await db().from("jobs").select("source_url").in("source_url", urls.slice(i, i + 50)); (data || []).forEach((d: any) => have.add(String(d.source_url).toLowerCase())); }
  const fresh = recs.filter((x) => !have.has(x.row.source_url.toLowerCase())); res.duplicates = recs.length - fresh.length; if (!fresh.length) return res;
  const { data: cats } = await db().from("categories").select("id,slug"); const catId = (s: string) => (cats || []).find((c: any) => c.slug === s)?.id;
  const names = [...new Set(fresh.map((x) => x.company))]; const orgId = new Map<string, string>();
  for (let i = 0; i < names.length; i += 50) { const { data } = await db().from("organisations").select("id,name").eq("country", iso).eq("claimed", false).in("name", names.slice(i, i + 50)); (data || []).forEach((o: any) => orgId.set(o.name, o.id)); }
  const need = names.filter((n) => !orgId.has(n));
  for (let i = 0; i < need.length; i += 50) { const part = need.slice(i, i + 50).map((n) => ({ kind: "employer", name: n, slug: slugify(n) + "-" + randomSuffix(), owner_id: adminId, country: iso, claimed: false, verification_status: "unverified", trial_posts_total: 0 })); const { data } = await db().from("organisations").insert(part).select("id,name"); (data || []).forEach((o: any) => orgId.set(o.name, o.id)); }
  const rows = fresh.map((x) => { const { category_slug, ...r } = x.row; return { ...r, org_id: orgId.get(x.company), posted_by: adminId, slug: slugify(r.title) + "-" + randomSuffix(), category_id: catId(category_slug) || catId("other") }; }).filter((r) => r.org_id && r.category_id);
  for (let i = 0; i < rows.length; i += 50) { const { error } = await db().from("jobs").insert(rows.slice(i, i + 50)); if (error) { res.error = "Some rows were rejected: " + error.message.slice(0, 120); } else res.added += Math.min(50, rows.length - i); }
  return res;
}
