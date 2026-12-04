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
export const portfolioUrl = (path: string | null | undefined) => (path ? `${supabaseUrl()}/storage/v1/object/public/kv-portfolio/${path}` : null);
