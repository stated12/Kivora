import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { respondSession } from "../../actions";
import { dateFmt } from "@/lib/format";
import Flash from "@/components/Flash";
export const metadata = { title: "My mentoring", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const me = await requireUser("/learn/mentors/mine"); const { data: m } = await db().from("le_mentors").select("*").eq("user_id", me.id).maybeSingle();
  if (!m) return <div className="wrap max-w-xl py-10"><p className="notice notice-info">You have not applied as a mentor. <Link href="/learn/mentors/apply" className="underline">Apply</Link></p></div>;
  const { data: ses } = m.status === "approved" ? await db().from("le_sessions").select("*").eq("mentor_id", m.id).order("created_at", { ascending: false }).limit(50) : { data: [] };
  return (<div className="wrap max-w-2xl py-8"><h1 className="text-3xl">My mentoring</h1><p className="mt-1 text-sm">Status: <span className="chip">{m.status}</span>{m.review_note ? ` ${m.review_note}` : ""}</p><div className="mt-2"><Flash err={sp.e} ok={sp.ok} /></div>
    <ul className="mt-4 space-y-3">{(ses || []).map((s: any) => <li key={s.id} className="card p-4 text-sm"><p><b>{s.topic}</b> · {s.status}{s.when_at ? ` · ${dateFmt(s.when_at, "Asia/Kolkata")}` : ""}</p>{s.preferred && <p className="text-muted">Prefers: {s.preferred}</p>}
      {s.status === "requested" && <div className="mt-2 flex flex-wrap items-end gap-2"><form action={respondSession} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="to" value="confirmed" /><input name="when_at" type="datetime-local" className="input max-w-[14rem]" /><input name="link_or_place" placeholder="Meeting link or place" className="input max-w-xs" /><button className="btn btn-ok btn-sm">Confirm</button></form><form action={respondSession}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="to" value="declined" /><button className="btn btn-line btn-sm">Decline</button></form></div>}
      {s.status === "confirmed" && <form action={respondSession} className="mt-2"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="to" value="completed" /><button className="btn btn-line btn-sm">Mark completed</button></form>}</li>)}{!(ses || []).length && <li className="text-muted">No requests yet.</li>}</ul></div>);
}
