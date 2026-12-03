import { db } from "./db";
import { straightKm, validCoord } from "./geo";
export const todayISO = () => new Date().toISOString().slice(0, 10);
const safe = (s: string) => s.replace(/[%,()*\\]/g, " ").trim().slice(0, 60);
export type JobQuery = { q?: string; city?: string; cat?: string; country?: string; mode?: string; alsoRemote?: boolean; type?: string; lat?: number | null; lng?: number | null; radius?: number; page?: number; orgId?: string; since?: string };
const SELECT = "*, org:kv_organisations(name,slug,verification_status,logo_url,claimed), cat:kv_categories(name,slug,regulated)";
/** Only genuinely open vacancies: published, not expired, deadline not passed. Order is organic (newest first). Nothing paid can change it. */
export async function searchJobs(o: JobQuery) {
  let q = db().from("jobs").select(SELECT).eq("status", "published").eq("is_demo", false).gt("expires_at", new Date().toISOString()).or(`deadline.is.null,deadline.gte.${todayISO()}`);
  if (o.orgId) q = q.eq("org_id", o.orgId);
  if (o.q && safe(o.q)) { const s = safe(o.q); q = q.or(`title.ilike.%${s}%,description.ilike.%${s}%,locality.ilike.%${s}%,city.ilike.%${s}%`); }
  if (o.city && safe(o.city)) { if (o.alsoRemote) q = q.or(`city.ilike.%${safe(o.city)}%,work_mode.eq.remote`); else q = q.ilike("city", `%${safe(o.city)}%`); }
  if (o.country && /^[A-Za-z]{2}$/.test(o.country)) q = q.eq("country", o.country.toUpperCase());
  if (o.since) q = q.gt("published_at", o.since);
  if (o.mode) q = q.eq("work_mode", o.mode);
  if (o.type) q = q.eq("employment_type", o.type);
  if (o.cat) { const { data: c } = await db().from("categories").select("id").eq("slug", o.cat).maybeSingle(); if (c) q = q.eq("category_id", c.id); }
  const near = validCoord(o.lat, o.lng);
  if (near) { const { data } = await q.order("published_at", { ascending: false }).limit(400);
    const r = o.radius || 10; const withD = (data || []).filter((j: any) => validCoord(j.lat, j.lng)).map((j: any) => ({ j, d: straightKm(Number(o.lat), Number(o.lng), j.lat, j.lng) })).filter((x: any) => x.d <= r).sort((a: any, b: any) => a.d - b.d);
    return { jobs: withD.map((x: any) => x.j), dist: Object.fromEntries(withD.map((x: any) => [x.j.id, x.d])) as Record<string, number>, more: false };
  }
  const page = Math.max(1, o.page || 1), size = 24; const { data } = await q.order("published_at", { ascending: false }).range((page - 1) * size, page * size);
  const rows = data || []; return { jobs: rows.slice(0, size), dist: {} as Record<string, number>, more: rows.length > size };
}
export async function getPublicJob(slug: string) {
  const { data } = await db().from("jobs").select("*, org:kv_organisations(id,name,slug,verification_status,logo_url,about,website,kind), cat:kv_categories(name,slug,regulated,fields)").eq("slug", slug).maybeSingle();
  return data || null;
}
export const isLive = (j: any) => j && !j.is_demo && j.status === "published" && j.expires_at && new Date(j.expires_at) > new Date() && (!j.deadline || j.deadline >= todayISO());
export async function listCategories() { const { data } = await db().from("categories").select("*").eq("active", true).order("sort"); return data || []; }
export async function getSetting<T = any>(key: string, fallback: T): Promise<T> { try { const { data } = await db().from("settings").select("value").eq("key", key).maybeSingle(); return (data?.value as T) ?? fallback; } catch { return fallback; } }
/** Plain-language state of an organisation's allowance, from the database only (never the browser clock). */
export function entitlement(org: any, usedStarter = 0, starterLimit = 0, purchasedLeft = 0) {
  const now = Date.now(); const ends = org.trial_ends_at ? new Date(org.trial_ends_at).getTime() : null;
  const active = ends != null && now <= ends; const total = org.trial_posts_total || 0, used = org.trial_posts_used || 0;
  const daysLeft = active && ends ? Math.max(0, Math.ceil((ends - now) / 864e5)) : 0;
  return { trialActive: active, trialEnded: ends != null && !active, trialPostsLeft: active ? Math.max(0, total - used) : 0, trialTotal: total, trialUsed: used, daysLeft, endsAt: org.trial_ends_at, starterLeft: Math.max(0, starterLimit - usedStarter), purchasedLeft, canPublish: (active && total - used > 0) || usedStarter < starterLimit || purchasedLeft > 0 };
}

/** Exact counts of live, non-demo jobs, computed in the database (the API caps row lists at 1000). Nothing is invented. */
export async function browseStats(source: string | null = null) {
  const { data, error } = await db().rpc("browse_stats", { p_source: source }); if (error || !data) return null;
  const cats = await listCategories().catch(() => [] as any[]); const catName = new Map<string, any>(cats.map((c: any) => [c.id, c]));
  return { total: Number(data.total) || 0, remote: Number(data.remote) || 0, checked: Number(data.checked) || 0, direct: Number(data.direct) || 0, imported: Number(data.imported) || 0,
    countries: (data.countries || []).map((x: any) => [x[0], Number(x[1])]) as [string, number][], cities: (data.cities || []).map((x: any) => [`${x[0]}|${x[1]}`, Number(x[2])]) as [string, number][],
    categories: (data.categories || []).map((x: any) => ({ n: Number(x[1]), cat: catName.get(x[0]) })).filter((x: any) => x.cat) as { n: number; cat: any }[],
    sources: (data.sources || []).map((x: any) => [x[0], Number(x[1])]) as [string, number][], months: (data.months || []).map((x: any) => [x[0], Number(x[1])]) as [string, number][] };
}
