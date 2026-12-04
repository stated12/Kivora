import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { REL_STATUS } from "@/lib/press";
import { dayFmt } from "@/lib/format";
import Flash from "@/components/Flash";
export const metadata = { title: "My press releases", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const me = await requireUser("/press/mine"); const { data } = await db().from("press_releases").select("id,title,status,plan_code,terms,created_at,paid").eq("user_id", me.id).order("created_at", { ascending: false }).limit(100);
  return (<div className="wrap max-w-3xl py-8"><div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl">My press releases</h1><Link href="/press/pricing" className="btn btn-primary btn-sm">New release</Link></div><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div><ul className="mt-3 space-y-3">{(data || []).map((r: any) => <li key={r.id}><Link href={`/press/mine/${r.id}`} className="card block p-4 hover:shadow-lg"><p className="font-bold">{r.title}</p><p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted"><span className={`chip ${r.status === "approved" ? "chip-ok" : r.status === "pending" || r.status === "awaiting_payment" ? "chip-warn" : ""}`}>{REL_STATUS[r.status]}</span>{r.terms?.name} · {dayFmt(r.created_at)}</p></Link></li>)}{!data?.length && <li className="card p-6 text-muted">You have not submitted a release yet. <Link href="/press/pricing" className="font-bold underline">See packages</Link></li>}</ul></div>);
}
