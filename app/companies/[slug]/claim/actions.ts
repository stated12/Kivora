"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean, cleanLong } from "@/lib/format";
export async function requestClaim(fd: FormData) {
  const slug = clean(fd.get("slug"), 120); const p = await requireUser(`/companies/${slug}/claim`); const back = (m: string, ok = false): never => redirect(`/companies/${slug}/claim?${ok ? "ok" : "e"}=${encodeURIComponent(m)}`);
  if (!(await allow("claim", 5, 86400, p.id))) back("Too many claim requests today."); const email = clean(fd.get("work_email"), 120).toLowerCase(), role = clean(fd.get("role_title"), 80); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back("Enter your work email address."); if (role.length < 2) back("Enter your role at the company."); if (fd.get("agree") !== "on") back("Please confirm you are authorised to represent this company.");
  const { data: o } = await db().from("organisations").select("id,claimed").eq("slug", slug).maybeSingle(); if (!o) redirect("/"); if (o.claimed) back("This company page has already been claimed.");
  const { error } = await db().from("org_claims").insert({ org_id: o.id, user_id: p.id, work_email: email, role_title: role, note: cleanLong(fd.get("note"), 500) || null }); if (error) back(/duplicate|unique/i.test(error.message) ? "You already have a claim waiting for review." : "Could not send the request.");
  back("Request sent. We check each claim by hand and will notify you.", true);
}
