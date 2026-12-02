import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/env";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
/** Only genuinely open jobs and organisations with a live job are listed. No empty or doorway pages. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = ["", "/jobs", "/hire", "/agencies", "/pricing", "/safety", "/privacy", "/terms", "/refunds", "/shipping", "/contact"].map((p) => ({ url: SITE_URL + p }));
  try { const { data } = await db().from("jobs").select("slug,updated_at,org:kv_organisations(slug)").eq("status", "published").eq("is_demo", false).gt("expires_at", new Date().toISOString()).limit(5000);
    const orgs = new Set<string>(); const jobs = (data || []).map((j: any) => { if (j.org?.slug) orgs.add(j.org.slug); return { url: `${SITE_URL}/jobs/${j.slug}`, lastModified: j.updated_at }; });
    return [...base, ...jobs, ...[...orgs].map((s) => ({ url: `${SITE_URL}/companies/${s}` }))]; } catch { return base; }
}
