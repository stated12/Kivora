import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { pushConfigured, sendPush } from "@/lib/push";
export const dynamic = "force-dynamic";
export const metadata = { title: "Phone notifications (admin)", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ gen?: string; sent?: string }> }) {
  const sp = await searchParams; const a = await requireAdmin(); const on = pushConfigured();
  const { count } = await db().from("push_subs").select("id", { count: "exact", head: true }).then((r: any) => r, () => ({ count: null }));
  let keys: { publicKey: string; privateKey: string } | null = null; if (sp.gen && !on) { try { keys = (await import("web-push")).default.generateVAPIDKeys(); } catch { keys = null; } }
  async function test() { "use server"; const x = await requireAdmin(); const n = await sendPush(x.id, { title: "Kivora test", body: "Phone notifications are working.", href: "/notifications" }); redirect(`/admin/push?sent=${n}`); }
  return (<div className="max-w-2xl"><h1 className="text-3xl">Phone notifications</h1>
    <p className="mt-1 text-sm text-muted">People turn these on from the Notifications page. Each alert Kivora already creates (applications, messages, interviews, verification) is also pushed to their phone.</p>
    <div className="card mt-4 p-4"><p className="text-lg font-extrabold">Status: {on ? <span className="text-ok">switched on</span> : <span className="text-warn">not set up yet</span>}</p><p className="text-sm text-muted">Devices subscribed: {count === null ? "table missing: run supabase/19_push.sql" : count}</p>
      {on && <form action={test} className="mt-3"><button className="btn btn-dark btn-sm">Send a test to my devices</button>{sp.sent !== undefined && <p className="mt-2 text-sm font-bold">{Number(sp.sent) > 0 ? `Sent to ${sp.sent} device(s).` : "Nothing sent. Open Notifications on your phone, tap Turn on, then try again."}</p>}</form>}</div>
    {!on && <div className="card mt-4 p-4"><h2 className="text-xl">Set up (once)</h2><ol className="mt-2 list-decimal space-y-2 pl-5 text-sm"><li>Run <b>supabase/19_push.sql</b> in the Supabase SQL editor.</li><li>Tap <b>Generate keys</b> below. The keys are shown only on this screen and are not stored anywhere. Do not send them to anyone, including in chat.</li><li>In Vercel → Settings → Environment Variables add: <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> (the public key), <code>VAPID_PRIVATE_KEY</code> (the private key) and <code>VAPID_SUBJECT</code> = <code>mailto:{a.email || "you@example.com"}</code>.</li><li>Redeploy, then open Notifications on your phone and tap Turn on.</li></ol>
      <p className="mt-3"><a href="/admin/push?gen=1" className="btn btn-primary btn-sm">Generate keys</a></p>
      {keys && <div className="mt-3 break-all rounded bg-soft p-3 text-xs"><p className="font-bold">Public key</p><p>{keys.publicKey}</p><p className="mt-2 font-bold">Private key (secret)</p><p>{keys.privateKey}</p><p className="mt-2 text-muted">Reloading this page makes new keys. Use one pair only.</p></div>}</div>}</div>);
}
