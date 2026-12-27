import { emailUser } from "./email";
import { db } from "./db";
import { sendPush } from "./push";
/** In-app notification for one recipient. Read state is per recipient (the row belongs to exactly one user). Never throws. */
export async function notify(userId: string | null | undefined, n: { title: string; body?: string; href?: string; email?: boolean }) {
  if (!userId) return;
  try { await db().from("notifications").insert({ user_id: userId, title: n.title.slice(0, 140), body: n.body?.slice(0, 300) || null, href: n.href || null }); } catch (e: any) { console.error("[notify] failed:", e?.message || e); }
  await sendPush(userId, { title: n.title, body: n.body, href: n.href });
  if (n.email) await emailUser(userId, { subject: n.title, body: n.body, href: n.href, kind: "notification" });
}
export async function notifyOrg(orgId: string, n: { title: string; body?: string; href?: string; email?: boolean }) {
  try { const { data } = await db().from("org_members").select("user_id").eq("org_id", orgId); await Promise.all((data || []).map((m: any) => notify(m.user_id, n))); } catch { /* best effort */ }
}
export async function audit(actor: string | null, action: string, target?: string, detail?: any) { try { await db().from("audit_logs").insert({ actor_id: actor, action, target: target || null, detail: detail || null }); } catch (e: any) { console.error("[audit] failed:", e?.message || e); } }
