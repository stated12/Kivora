import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/env";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
/** Only genuinely open jobs and organisations with a live job are listed. No empty or doorway pages. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = ["", "/jobs", "/hire", "/agencies", "/pricing", "/safety", "/privacy", "/terms", "/refunds", "/shipping", "/contact", "/resources", "/learn", "/learn/courses", "/learn/mentors", "/learn/projects", "/learn/business", "/advertise", "/advertising-policy", "/local", "/local/free", "/local/join", "/press", "/press/pricing"].map((p) => ({ url: SITE_URL + p }));
  const { ARTICLES } = await import("@/lib/articles"); ARTICLES.forEach((a) => base.push({ url: `${SITE_URL}/resources/${a.slug}`, lastModified: a.updated }));
  try { const { data } = await db().from("jobs").select("slug,updated_at,org:kv_organisations(slug)").eq("status", "published").eq("is_demo", false).gt("expires_at", new Date().toISOString()).limit(5000);
    const orgs = new Set<string>(); const jobs = (data || []).map((j: any) => { if (j.org?.slug) orgs.add(j.org.slug); return { url: `${SITE_URL}/jobs/${j.slug}`, lastModified: j.updated_at }; });
    const { data: pr } = await db().from("ls_providers").select("slug,updated_at").eq("status", "active").limit(5000); const { data: cs } = await db().from("ls_categories").select("slug").eq("enabled", true); const { data: pe } = await db().from("press_releases").select("slug,published_at").eq("status", "approved").gt("expires_at", new Date().toISOString()).limit(5000);
    const { data: lc } = await db().from("le_courses").select("slug,updated_at").eq("status", "active").limit(40000); const learn = (lc || []).map((c: any) => ({ url: `${SITE_URL}/learn/courses/${c.slug}`, lastModified: c.updated_at }));
    return [...base, ...learn, ...jobs, ...[...orgs].map((s) => ({ url: `${SITE_URL}/companies/${s}` })), ...(pr || []).map((p: any) => ({ url: `${SITE_URL}/local/p/${p.slug}`, lastModified: p.updated_at })), ...(cs || []).map((c: any) => ({ url: `${SITE_URL}/local/search?cat=${c.slug}` })), ...(pe || []).map((r: any) => ({ url: `${SITE_URL}/press/${r.slug}`, lastModified: r.published_at }))]; } catch { return base; }
}
