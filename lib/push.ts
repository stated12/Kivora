import { db } from "./db";
/** Web push is on only when all three keys are set in Vercel. Otherwise everything here does nothing. */
export const pushPublicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
export const pushConfigured = () => !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
/** Sends one push to every device the user switched notifications on for. Never throws. Dead subscriptions are removed. */
export async function sendPush(userId: string, n: { title: string; body?: string; href?: string }): Promise<number> {
  if (!pushConfigured()) return 0;
  try {
    const wp = (await import("web-push")).default; wp.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    const { data } = await db().from("push_subs").select("id,endpoint,p256dh,auth").eq("user_id", userId).limit(10); let ok = 0;
    const payload = JSON.stringify({ title: n.title.slice(0, 100), body: (n.body || "").slice(0, 160), href: n.href && n.href.startsWith("/") ? n.href : "/notifications" });
    await Promise.all((data || []).map(async (s: any) => { try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 }); ok++; } catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await db().from("push_subs").delete().eq("id", s.id); } }));
    return ok;
  } catch (e: any) { console.error("[push] failed:", e?.message || e); return 0; }
}
