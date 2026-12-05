import { createHmac, createHash, timingSafeEqual } from "crypto";
import { db } from "./db";
import { supabaseService, supabaseUrl } from "./env";
export const AD_BUCKET = "kv-ads";
const secret = () => createHmac("sha256", supabaseService() || "dev").update("kivora-ads-v1").digest();
export const adImageUrl = (path: string | null | undefined) => (path ? `/api/img/${AD_BUCKET}/${path}` : null);
/** Signed token handed out only when an ad is actually served. Impressions and clicks without a valid, unexpired token are ignored. */
export function adToken(campaignId: string, ttlMs = 30 * 60 * 1000) { const exp = Date.now() + ttlMs; return `${exp}.${createHmac("sha256", secret()).update(`${campaignId}.${exp}`).digest("hex").slice(0, 32)}`; }
export function adTokenOk(campaignId: string, token: string) {
  const [exp, sig] = String(token || "").split("."); if (!exp || !sig || Number(exp) < Date.now()) return false;
  const want = createHmac("sha256", secret()).update(`${campaignId}.${exp}`).digest("hex").slice(0, 32); const a = Buffer.from(sig), b = Buffer.from(want); return a.length === b.length && timingSafeEqual(a, b);
}
export const visitorHash = (ip: string, ua: string) => createHash("sha256").update(`${secret().toString("hex")}|${ip}|${ua}|${new Date().toISOString().slice(0, 10)}`).digest("hex").slice(0, 32);
export const looksLikeBot = (ua: string) => !ua || /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|python-requests|curl|wget|httpclient|lighthouse/i.test(ua);
/** Only https links to a real-looking public host. No credentials, no localhost or private addresses. */
export function safeUrl(raw: string): string | null {
  try { const u = new URL(raw.trim()); if (u.protocol !== "https:" || u.username || u.password) return null; const h = u.hostname.toLowerCase();
    if (!h.includes(".") || h === "localhost" || /^(\d{1,3}\.){3}\d{1,3}$/.test(h) || h.endsWith(".local") || h.endsWith(".internal") || h.includes("[")) return null; if (raw.length > 500) return null; return u.toString(); } catch { return null; }
}
const IMG = ["image/jpeg", "image/png", "image/webp"];
function sniff(b: Buffer) { if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg"; if (b[0] === 0x89 && b.slice(1, 4).toString() === "PNG") return "image/png"; if (b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP") return "image/webp"; return null; }
/** Ad images go to the public ads bucket after the real file type is checked (not just the name). Max 1 MB. */
export async function uploadAdImage(file: FormDataEntryValue | null, folder: string, bucket: string = AD_BUCKET): Promise<{ path?: string; error?: string }> {
  if (!file || typeof file === "string" || !(file as File).size) return {}; const f = file as File;
  if (f.size > 1024 * 1024) return { error: "The image is larger than 1 MB." };
  const buf = Buffer.from(await f.arrayBuffer()); const t = sniff(buf); if (!t || !IMG.includes(t) || (f.type && !IMG.includes(f.type))) return { error: "Upload a JPG, PNG or WebP image." };
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${t === "image/jpeg" ? "jpg" : t.split("/")[1]}`;
  let { error } = await db().storage.from(bucket).upload(path, buf, { contentType: t, upsert: false });
  if (error && /not found|does not exist/i.test(error.message)) { await db().storage.createBucket(bucket, { public: true }).catch(() => null); ({ error } = await db().storage.from(bucket).upload(path, buf, { contentType: t, upsert: false })); }
  if (error) { console.error("[ads upload]", error.message); return { error: "Upload failed. Please try again." }; } return { path };
}
export type Served = { id: string; headline: string; body: string | null; cta_label: string; creative_path: string | null; advertiser: string; token: string };
export async function serveAds(placement: string, country?: string | null, category?: string | null, limit = 1): Promise<Served[]> {
  try { const { data: cfg } = await db().from("settings").select("value").eq("key", "ads").maybeSingle(); if (cfg?.value?.enabled === false) return []; const { data } = await db().rpc("serve_ads", { p_placement: placement, p_country: country || null, p_category: category || null, p_limit: limit }); return (data || []).map((a: any) => ({ ...a, token: adToken(a.id) })); } catch { return []; }
}
/** Display status. "Live" and "Completed" are derived from the dates, so no background job is needed to start or stop a campaign. */
export function campaignLabel(c: { status: string; start_date: string; end_date: string; tz?: string }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: c.tz || "UTC" });
  if (c.status === "approved") return today < c.start_date ? "Approved, starts " + c.start_date : today > c.end_date ? "Completed" : "Live";
  if (c.status === "paused" && today > c.end_date) return "Completed (was paused)";
  return ({ draft: "Draft", pending_payment: "Waiting for payment", payment_failed: "Payment failed", pending_approval: "In review", changes_requested: "Changes requested", paused: "Paused", rejected: "Rejected", cancelled: "Cancelled", refunded: "Refunded" } as Record<string, string>)[c.status] || c.status;
}
export const ADV_CATEGORIES: [string, string][] = [["brand", "Consumer brand"], ["institution", "School, college or training institute"], ["course_creator", "Course creator or trainer"], ["tools_hardware", "Tools, equipment, hardware or building materials"], ["finance_insurance", "Insurance or financial services"], ["property", "Property or facilities management"], ["local_business", "Local business or shop"], ["recruitment", "Employer or recruitment business"], ["other", "Other"]];
export const OBJECTIVES: [string, string][] = [["awareness", "Brand awareness"], ["traffic", "Visits to my website"], ["hiring_brand", "Employer brand / hiring interest"]];
