import PushToggle from "@/components/PushToggle";
import { pushPublicKey } from "@/lib/push";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { markNotificationsRead } from "../actions";
import { setEmailPref } from "../email/actions";
import { dateFmt } from "@/lib/format";
export const metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const p = await requireUser("/notifications");
  const { data } = await db().from("notifications").select("*").eq("user_id", p.id).order("created_at", { ascending: false }).limit(50);
  const { data: me } = await db().from("profiles").select("email_optout").eq("id", p.id).maybeSingle(); const emailOn = !me?.email_optout;
  const unread = (data || []).filter((n: any) => !n.read_at).length;
  return (<div className="wrap max-w-2xl py-8"><div className="flex items-center justify-between"><h1 className="text-3xl">Notifications</h1>{unread > 0 && <form action={markNotificationsRead}><button className="btn btn-line btn-sm">Mark all read</button></form>}</div>
    <PushToggle publicKey={pushPublicKey()} />
    {(data || []).length ? <ul className="card mt-4 divide-y divide-line">{data!.map((n: any) => <li key={n.id} className={n.read_at ? "" : "bg-warn-soft/40"}><a href={`/notifications/open?id=${n.id}`} className="flex items-start gap-3 p-4 hover:bg-soft"><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.read_at ? "bg-line" : "bg-brand"}`} aria-hidden /><span className="min-w-0 grow"><span className={`block ${n.read_at ? "font-semibold" : "font-extrabold"}`}>{n.title}</span>{n.body && <span className="block text-sm text-muted">{n.body}</span>}<span className="block text-xs text-muted">{dateFmt(n.created_at, "Asia/Kolkata")}</span></span><span className="self-center text-muted" aria-hidden>›</span></a></li>)}</ul> : <p className="card mt-4 p-8 text-center text-muted">No notifications yet.</p>}<form action={setEmailPref} className="mt-4 flex flex-wrap items-center gap-3 text-sm"><input type="hidden" name="on" value={emailOn ? "0" : "1"} /><span>Email updates about messages, applications and interviews: <b>{emailOn ? "on" : "off"}</b></span><button className="btn btn-line btn-sm">{emailOn ? "Turn off" : "Turn on"}</button></form></div>);
}
