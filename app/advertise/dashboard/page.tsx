import Link from "next/link";
import { requireAdvertiser } from "@/lib/session";
import { db } from "@/lib/db";
import { rupees, dayFmt } from "@/lib/format";
import { campaignLabel } from "@/lib/ads";
import AdvNav from "@/components/AdvNav";
import Flash from "@/components/Flash";
export const metadata = { title: "Advertiser dashboard", robots: { index: false } };
export const dynamic = "force-dynamic";
const tone = (l: string) => /Live/.test(l) ? "chip-ok" : /payment|review|Changes|Draft/i.test(l) ? "chip-warn" : "";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; welcome?: string }> }) {
  const sp = await searchParams; const { adv } = await requireAdvertiser();
  const { data: cs } = await db().from("campaigns").select("id,name,status,placement_id,start_date,end_date,tz,days,amount_paise,headline").eq("advertiser_id", adv.id).order("created_at", { ascending: false }).limit(200);
  const ids = (cs || []).map((c: any) => c.id); const { data: st } = ids.length ? await db().rpc("ad_stats", { p_ids: ids }) : { data: [] }; const sm: Record<string, any> = {}; (st || []).forEach((s: any) => (sm[s.campaign_id] = s));
  const { data: paid } = await db().from("orders").select("amount_paise,status").eq("advertiser_id", adv.id).in("status", ["paid"]);
  const spend = (paid || []).reduce((n: number, o: any) => n + o.amount_paise, 0); const imp = Object.values(sm).reduce((n: number, s: any) => n + Number(s.impressions || 0), 0), clk = Object.values(sm).reduce((n: number, s: any) => n + Number(s.clicks || 0), 0);
  return (<div className="wrap py-8"><AdvNav /><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl">Advertiser dashboard</h1><p className="text-sm text-muted">{adv.business_name}{adv.status === "suspended" ? " · account suspended" : ""}</p></div><Link href="/advertise/campaigns/new" className="btn btn-primary">New campaign</Link></div>
    <div className="mt-3"><Flash err={sp.e} ok={sp.ok} />{sp.welcome && <p className="notice notice-ok">Your advertiser account is ready. Create your first campaign.</p>}{adv.status === "suspended" && <p className="notice notice-bad mt-2">Your account is suspended{adv.status_note ? `: ${adv.status_note}` : ""}. Your campaigns are not being shown.</p>}</div>
    <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4"><div className="card p-4"><p className="label">Total paid</p><p className="text-2xl font-extrabold">{rupees(spend)}</p></div><div className="card p-4"><p className="label">Impressions</p><p className="text-2xl font-extrabold">{imp}</p></div><div className="card p-4"><p className="label">Clicks</p><p className="text-2xl font-extrabold">{clk}</p></div><div className="card p-4"><p className="label">Click rate</p><p className="text-2xl font-extrabold">{imp ? ((clk / imp) * 100).toFixed(2) + "%" : "-"}</p></div></div>
    <p className="mt-2 text-xs text-muted">Pricing is a fixed daily rate, so there is no budget to run out. Conversion tracking is not available yet, so no conversions are shown. An impression is counted when at least half the ad is visible for a second, once per visitor per hour.</p>
    <h2 className="mt-6 text-2xl">Your campaigns</h2>{cs?.length ? <div className="mt-3 space-y-3">{cs.map((c: any) => { const l = campaignLabel(c); const s = sm[c.id] || {}; return (<Link key={c.id} href={`/advertise/campaigns/${c.id}`} className="card block p-4 hover:border-brand"><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-lg">{c.name}</b><span className={`chip ${tone(l)}`}>{l}</span></div><p className="mt-1 text-sm text-muted">{c.headline} · {dayFmt(c.start_date)} to {dayFmt(c.end_date)} · {c.amount_paise ? rupees(c.amount_paise) : "price not set"}</p><p className="mt-1 text-sm">{Number(s.impressions || 0)} impressions · {Number(s.clicks || 0)} clicks</p></Link>); })}</div> : <div className="card mt-3 p-6 text-center"><p>No campaigns yet.</p><Link href="/advertise/campaigns/new" className="btn btn-primary mt-3">Create your first campaign</Link></div>}</div>);
}
