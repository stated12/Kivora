import { db } from "./db";
import { supabaseUrl } from "./env";
import { safeUrl } from "./ads";
export const pubUrl = (bucket: string, path?: string | null) => (path ? `${supabaseUrl()}/storage/v1/object/public/${bucket}/${path}` : "");
export const LEVELS: [string, string][] = [["beginner", "Beginner"], ["intermediate", "Intermediate"], ["advanced", "Advanced"], ["all", "All levels"]];
export const MODES: [string, string][] = [["online", "Online"], ["offline", "In person"], ["hybrid", "Hybrid"]];
export const PROVIDER_KINDS: [string, string][] = [["university", "University"], ["college", "College"], ["school", "School"], ["vocational", "Vocational centre"], ["institute", "Training institute"], ["trainer", "Independent trainer"], ["association", "Industry association"], ["ngo", "NGO"], ["corporate", "Corporate training"]];
export const ENROL_STATUS: Record<string, string> = { interested: "Interested", enrolled: "Enrolled", in_progress: "In progress", self_completed: "Marked complete by me (self-reported)", provider_confirmed: "Completion confirmed by provider", assessment_passed: "Assessment passed", credential_issued: "Credential issued" };
export const CRED_TYPES: [string, string][] = [["participation", "Participation certificate"], ["completion", "Course completion certificate"], ["assessed", "Assessed skills certificate"], ["provider_credential", "Industry or provider credential"], ["academic_credit", "Academic credit"], ["regulated", "Regulated qualification or licence"]];
export const credTypeName = (t: string) => CRED_TYPES.find((c) => c[0] === t)?.[1] || t;
export const VERIF: Record<string, string> = { self_reported: "Self-reported (not checked by Kivora)", evidence_reviewed: "Evidence reviewed by Kivora", issuer_verified: "Verified with the issuer", kivora_issued: "Issued through a Kivora-hosted course" };
export const SKILL_EVIDENCE: Record<string, string> = { declared: "Declared by learner", course: "Course completed", assessment: "Assessment verified", project: "Project verified", employer: "Employer validated", institution: "Institution verified" };
export const PROJECT_CATS = ["Development", "Design", "Social media", "Digital marketing", "Writing", "Translation", "Video editing", "Data entry", "Accounting", "Research", "Consulting", "Photography", "Virtual assistance", "Vocational assignment"];
export const MENTOR_TOPICS = ["Career planning", "Entrepreneurship", "Leadership", "Technology", "Agriculture", "Marketing", "Finance", "Education", "Professional development"];
export const RESOURCE_KINDS: [string, string][] = [["scheme", "Government scheme (official source)"], ["registration", "Business registration"], ["guide", "Guide"], ["template", "Template"], ["incubator", "Incubator or programme"], ["funding", "Funding programme"]];
export const feeLabel = (c: any) => (c.fee_type === "free" ? "Free to learn" : c.fee_type === "paid" ? "Paid" : "Fees vary");
export const certLabel = (c: any) => (c.cert_type === "free" ? "Free certificate" : c.cert_type === "paid" ? "Paid certificate or exam" : c.cert_type === "none" ? "No certificate" : "Certificate availability varies");
export const labelsFor = (c: any) => [feeLabel(c), certLabel(c), c.hosting === "kivora" ? "Kivora-hosted" : "External provider", ({ online: "Online", offline: "In person", hybrid: "Hybrid" } as any)[c.mode]].filter(Boolean) as string[];
export const slugOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "course";
export const canonical = (u: string) => { try { const x = new URL(u); x.hash = ""; x.search = ""; return (x.origin + x.pathname).replace(/\/$/, "").toLowerCase(); } catch { return null; } };
export const httpsUrl = (u: string) => { const s = safeUrl(u); return s && s.startsWith("https://") ? s : null; };
export const safeTerm = (s: string) => s.replace(/[%,()*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
export type CourseQuery = { q?: string; cat?: string; fee?: string; mode?: string; level?: string; cert?: string; src?: string; hosting?: string; page?: number };
export const PAGE = 24;
export async function searchCourses(o: CourseQuery) {
  let q = db().from("le_courses").select("id,slug,title,provider_name,summary,category_slug,fee_type,cert_type,mode,level,duration_text,hosting,source_key,last_verified_at,language", { count: "exact" }).eq("status", "active");
  const t = safeTerm(o.q || ""); if (t) q = q.or(`title.ilike.%${t}%,provider_name.ilike.%${t}%,summary.ilike.%${t}%`);
  if (o.cat) q = q.eq("category_slug", o.cat); if (o.fee === "free" || o.fee === "paid") q = q.eq("fee_type", o.fee); if (["online", "offline", "hybrid"].includes(o.mode || "")) q = q.eq("mode", o.mode);
  if (o.level) q = q.eq("level", o.level); if (o.cert === "yes") q = q.in("cert_type", ["free", "paid"]); if (o.src) q = q.eq("source_key", o.src); if (o.hosting === "kivora") q = q.eq("hosting", "kivora");
  const pg = Math.max(1, o.page || 1); const { data, count } = await q.order("hosting", { ascending: false }).order("last_verified_at", { ascending: false, nullsFirst: false }).order("title").range((pg - 1) * PAGE, pg * PAGE - 1);
  return { rows: data || [], total: count || 0, page: pg, pages: Math.max(1, Math.ceil((count || 0) / PAGE)) };
}
export async function learnerName(uid: string) { const { data } = await db().from("profiles").select("full_name,email").eq("id", uid).maybeSingle(); return data?.full_name || data?.email || "Learner"; }
export async function myProvider(uid: string) { const { data } = await db().from("le_providers").select("*").eq("user_id", uid).order("created_at").limit(1); return data?.[0] || null; }
export async function lAudit(actor: string | null, action: string, target?: string, detail?: any) { try { await db().from("le_audit").insert({ actor_id: actor, action, target: target || null, detail: detail || null }); } catch (e: any) { console.error("[le_audit]", e?.message || e); } }
/** Live jobs whose required skills overlap the given skills. Only genuinely open vacancies. */
export async function relatedJobs(skills: string[], limit = 5) {
  if (!skills.length) return [] as any[]; const now = new Date().toISOString();
  const { data } = await db().from("jobs").select("id,slug,title,city,employment_type,skills,org:kv_organisations(name)").eq("status", "published").eq("is_demo", false).gt("expires_at", now).overlaps("skills", skills).limit(limit); return data || [];
}
/** Why a job matches a learner's skills, and which required skills are missing. Never rejects anyone: it only explains. */
export const skillMatch = (jobSkills: string[], mine: string[]) => { const m = new Set(mine.map((s) => s.toLowerCase())); const have = jobSkills.filter((s) => m.has(s.toLowerCase())); return { have, missing: jobSkills.filter((s) => !m.has(s.toLowerCase())) }; };
