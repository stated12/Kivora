import { db } from "./db";
/** Honest response rate: only shown with at least 5 applications older than 7 days. Never invented. */
export async function responseNote(orgId: string): Promise<string | null> {
  try { const { data } = await db().rpc("org_response_stats", { p_org: orgId }); const r = Array.isArray(data) ? data[0] : data; const total = Number(r?.total || 0), got = Number(r?.responded || 0);
    if (total < 5) return null; return `Responded to ${Math.round((got / total) * 100)}% of applications within 7 days (based on ${total} applications)`; } catch { return null; }
}
