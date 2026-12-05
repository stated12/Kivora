import { db } from "./db";
import { rupees } from "./format";
export const PRESS_CATS: [string, string][] = [["announcement", "Announcement"], ["hiring", "Hiring and workforce"], ["product", "Product or service launch"], ["funding", "Funding and investment"], ["partnership", "Partnership"], ["event", "Event"], ["award", "Award or recognition"], ["training", "Training and education"], ["other", "Other"]];
export const catLabel = (c: string) => PRESS_CATS.find((x) => x[0] === c)?.[1] || c;
export type Plan = { code: string; name: string; tagline: string | null; description: string | null; price_paise: number; active: boolean; highlight: boolean; sort: number; max_per_month: number | null; visible_days: number; featured_days: number; homepage_days: number; priority_review: boolean; analytics: "views" | "full"; max_words: number; max_images?: number; cta_label: string | null };
export type Benefit = { id: string; label: string; detail: string | null; sort: number; active: boolean };
/** Everything the pricing page, submit form and admin screens need. All of it comes from the database. */
export async function loadPlans(all = false) {
  let pq = db().from("press_plans").select("*").order("sort"); if (!all) pq = pq.eq("active", true);
  const [{ data: plans }, { data: ben }, { data: pb }] = await Promise.all([pq, db().from("press_benefits").select("*").order("sort"), db().from("press_plan_benefits").select("*")]);
  const m = new Map<string, { included: boolean; note: string | null }>(); (pb || []).forEach((r: any) => m.set(`${r.plan_code}|${r.benefit_id}`, { included: r.included, note: r.note }));
  return { plans: (plans || []) as Plan[], benefits: ((ben || []) as Benefit[]).filter((b) => all || b.active), has: (code: string, id: string) => m.get(`${code}|${id}`) };
}
export const priceText = (p: { price_paise: number }) => (p.price_paise > 0 ? rupees(p.price_paise) : "Free");
export const days = (n: number) => (n % 365 === 0 && n >= 365 ? `${n / 365} year${n === 365 ? "" : "s"}` : `${n} days`);
/** Plain facts derived from the plan's numbers, so the page can never promise something the settings do not give. */
export const planFacts = (p: Plan) => [`Listed in the newsroom for ${days(p.visible_days)}`, p.max_per_month ? `Up to ${p.max_per_month} per month` : "No monthly limit", `Up to ${p.max_words} words`, p.max_images ? `Up to ${p.max_images} image${p.max_images > 1 ? "s" : ""}` : "Text only (no images)", p.featured_days ? `Featured at the top for ${days(p.featured_days)}` : null, p.homepage_days ? `On the Kivora homepage for ${days(p.homepage_days)}` : null, p.priority_review ? "Reviewed ahead of standard submissions" : null, p.analytics === "full" ? "Views, link clicks and daily chart" : "View count"].filter(Boolean) as string[];
export const words = (s: string) => (s.trim().match(/\S+/g) || []).length;
export const taxNote = (t: any) => (t?.enabled && Number(t.rate_percent) > 0 ? (t.inclusive !== false ? `Prices include ${t.label || "tax"} at ${t.rate_percent}%.` : `${t.label || "Tax"} at ${t.rate_percent}% is added at checkout.`) : "No tax is added at checkout.");
export const isLive = (r: any) => r.status === "approved" && r.expires_at && new Date(r.expires_at) > new Date();
export const REL_STATUS: Record<string, string> = { awaiting_payment: "Waiting for payment", pending: "In editorial review", approved: "Published", rejected: "Not approved", withdrawn: "Taken down", refunded: "Refunded" };
