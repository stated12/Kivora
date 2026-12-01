import Link from "next/link";
import { db } from "@/lib/db";
export default async function Bell({ userId }: { userId: string }) {
  let n = 0; try { const { count } = await db().from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null); n = count || 0; } catch { /* ignore */ }
  return (<Link href="/notifications" aria-label={n ? `${n} unread notifications` : "Notifications"} className="relative flex h-10 w-10 items-center justify-center rounded-full hover:bg-soft"><span aria-hidden>🔔</span>{n > 0 && <span className="absolute right-0 top-0 rounded-full bg-brand px-1.5 text-[10px] font-extrabold text-white">{n > 9 ? "9+" : n}</span>}</Link>);
}
