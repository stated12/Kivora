"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { clean } from "@/lib/format";
import { cleanParams, toQuery, describe } from "@/lib/alerts";
const back = (m: string, ok = false): never => redirect(`/candidate/alerts?${ok ? "ok" : "e"}=${encodeURIComponent(m)}`);
export async function saveSearch(fd: FormData) {
  const p = await requireUser("/jobs"); const params = cleanParams(Object.fromEntries(fd.entries())); if (!Object.keys(params).length) back("Choose a keyword, place or field first, then save the search.");
  const { count } = await db().from("saved_searches").select("id", { count: "exact", head: true }).eq("user_id", p.id); if ((count || 0) >= 10) back("You can keep up to 10 job alerts. Delete one first.");
  const name = clean(fd.get("name"), 80) || describe(params).slice(0, 80); const { error } = await db().from("saved_searches").insert({ user_id: p.id, name, params }); if (error) back("Could not save the alert.");
  back("Job alert saved. New matching jobs will show here.", true);
}
export async function openSearch(fd: FormData) {
  const p = await requireUser("/candidate/alerts"); const id = clean(fd.get("id"), 40); const { data: s } = await db().from("saved_searches").select("params").eq("id", id).eq("user_id", p.id).maybeSingle(); if (!s) back("Alert not found.");
  await db().from("saved_searches").update({ last_seen_at: new Date().toISOString() }).eq("id", id).eq("user_id", p.id); redirect(`/jobs?${toQuery(cleanParams(s.params))}`);
}
export async function deleteSearch(fd: FormData) { const p = await requireUser("/candidate/alerts"); await db().from("saved_searches").delete().eq("id", clean(fd.get("id"), 40)).eq("user_id", p.id); revalidatePath("/candidate/alerts"); back("Alert deleted.", true); }
