import { db } from "./db";
export type LsCat = { slug: string; name: string; blurb: string | null };
export async function lsCategories(): Promise<LsCat[]> { try { const { data } = await db().from("ls_categories").select("slug,name,blurb").eq("enabled", true).order("sort"); return data || []; } catch { return []; } }
export const CAT_ICON: Record<string, string> = { electrician: "⚡", plumber: "🔧", carpenter: "🪚", painter: "🎨", "ac-appliance-repair": "❄️", "home-cleaning": "🧹", "pest-control": "🪲", mechanic: "🛵", driver: "🚗", tutor: "📚", "beauty-wellness": "💆", "cook-chef": "🍲", gardener: "🌿", "mason-contractor": "🧱", tailor: "🧵", photographer: "📷", movers: "📦", caregiver: "🤝", "it-support": "💻", handyman: "🛠️" };
export const icon = (s: string) => CAT_ICON[s] || "🛠️";
export const stars = (n: number) => { const r = Math.round(n); return "★".repeat(r) + "☆".repeat(5 - r); };
export const REQ_STATUS: Record<string, string> = { pending: "Waiting for reply", accepted: "Accepted", declined: "Declined", completed: "Done", cancelled: "Cancelled" };
/** Local Services is free. This is the single statement the pages show, mirrored by the database guard on kv_settings 'local'. */
export const FREE_POINTS = ["No registration fee", "No listing fee", "No subscription", "No paid verification", "No booking commission", "Free to browse, contact and send requests"];
export const lsAd = (slug?: string | null) => (slug ? `ls:${slug}` : null);
import { supabaseUrl } from "./env";
export const portfolioUrl = (path: string | null | undefined) => (path ? `/api/img/kv-portfolio/${path}` : null);

/** Adds photo_path to provider rows. Done as a separate query so pages keep working even before SQL 17 has been run. */
export async function attachPhotos<T extends { id: string }>(rows: T[]): Promise<(T & { photo_path?: string | null })[]> {
  if (!rows.length) return rows;
  try { const { data, error } = await db().from("ls_providers").select("id,photo_path").in("id", rows.map((r) => r.id)); if (error) return rows; const m = new Map((data || []).map((x: any) => [x.id, x.photo_path])); return rows.map((r) => ({ ...r, photo_path: (m.get(r.id) as string | null) || null })); } catch { return rows; }
}
