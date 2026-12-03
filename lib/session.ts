import { redirect } from "next/navigation";
import { db } from "./db";
import { currentUser } from "./supabase-server";
import { adminEmails } from "./env";
export type Profile = { id: string; email?: string; full_name: string | null; phone: string | null; role: string; country?: string | null; isAdmin: boolean };
export async function getProfile(): Promise<Profile | null> {
  const u = await currentUser(); if (!u) return null;
  const { data } = await db().from("profiles").select("*").eq("id", u.id).maybeSingle();
  const isAdmin = !!u.email && adminEmails().includes(u.email.toLowerCase());
  return { id: u.id, email: u.email, full_name: data?.full_name ?? null, phone: data?.phone ?? null, role: data?.role || "candidate", isAdmin };
}
export async function requireUser(next = "/"): Promise<Profile> { const p = await getProfile(); if (!p) redirect("/login?next=" + encodeURIComponent(next)); return p; }
export async function requireAdmin(): Promise<Profile> { const p = await requireUser("/admin"); if (!p.isAdmin) redirect("/"); return p; }
/** The organisation(s) this user belongs to. Membership is the ONLY thing that grants access to an organisation's data. */
export async function myOrgs(userId: string) {
  const { data } = await db().from("org_members").select("role, org:kv_organisations(*)").eq("user_id", userId).order("created_at");
  return (data || []).filter((m: any) => m.org).map((m: any) => ({ ...m.org, my_role: m.role }));
}
export async function requireOrg(next = "/org") { const p = await requireUser(next); const orgs = await myOrgs(p.id); if (!orgs.length) redirect("/register?type=employer"); return { p, org: orgs[0], orgs }; }
export async function myCandidate(userId: string) { const { data } = await db().from("candidates").select("*").eq("user_id", userId).maybeSingle(); return data || null; }
/** Advertiser access: a signed-in user with an advertiser profile. Completely separate from employer/agency membership. */
export async function myAdvertiser(userId: string) { const { data } = await db().from("advertisers").select("*").eq("user_id", userId).maybeSingle(); return data || null; }
export async function requireAdvertiser(next = "/advertise/dashboard") { const p = await requireUser(next); const adv = await myAdvertiser(p.id); if (!adv) redirect("/advertise/register"); return { p, adv }; }
/** Who may see an application's messages and interviews: the candidate who applied, or a member of the organisation that owns the job. */
export async function appAccess(appId: string, userId: string) {
  const { data: a } = await db().from("applications").select("id,status,candidate_id,job:kv_jobs(id,title,slug,org_id,org:kv_organisations(name))").eq("id", appId).maybeSingle(); if (!a || !a.job) return null;
  if (a.candidate_id === userId) return { a, side: "candidate" as const };
  const { data: m } = await db().from("org_members").select("org_id").eq("org_id", a.job.org_id).eq("user_id", userId).maybeSingle(); return m ? { a, side: "employer" as const } : null;
}
