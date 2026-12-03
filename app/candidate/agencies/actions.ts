"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { clean } from "@/lib/format";
import { notifyOrg, audit } from "@/lib/notify";
const back = (m: string, ok = false): never => redirect(`/candidate/agencies?${ok ? "ok" : "e"}=${encodeURIComponent(m)}`);
/** Candidate controls consent: accept, decline, or withdraw at any time. Withdrawing also withdraws that agency's live submissions. */
export async function respondRepresentation(fd: FormData) {
  const p = await requireUser("/candidate/agencies"); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 10); const to = ({ accept: "accepted", decline: "declined", revoke: "revoked" } as Record<string, string>)[act]; if (!to) back("Invalid action.");
  const from = act === "revoke" ? ["accepted"] : ["pending"]; const { data } = await db().from("representations").update({ status: to, responded_at: new Date().toISOString() }).eq("id", id).eq("candidate_id", p.id).in("status", from).select("agency_org_id"); if (!data?.length) back("That request can no longer be changed.");
  if (to === "revoked") await db().from("submissions").update({ status: "withdrawn", updated_at: new Date().toISOString() }).eq("agency_org_id", data[0].agency_org_id).eq("candidate_id", p.id).in("status", ["submitted", "interviewing"]);
  await notifyOrg(data[0].agency_org_id, { title: `A candidate ${to} your representation request`, href: "/org/agency" }); await audit(p.id, "representation_" + to, id); revalidatePath("/candidate/agencies"); back("Saved.", true);
}
