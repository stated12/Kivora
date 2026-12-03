import Link from "next/link";
import { db } from "@/lib/db";
import { rupees } from "@/lib/format";
import { getSetting } from "@/lib/jobs";
export const metadata = { title: "Advertise on Kivora", description: "Reach people searching for jobs and hiring teams. Fixed daily prices, clearly labelled ads, honest reporting." };
export const revalidate = 300;
export default async function Page() {
  const [{ data: pl }, cfg] = await Promise.all([db().from("ad_placements").select("*").eq("enabled", true).order("sort"), getSetting<any>("ads", {})]);
  return (<div className="wrap py-10"><p className="kicker">Kivora Promote</p><h1 className="mt-1 text-4xl">Put your brand in front of people who are job-hunting and hiring</h1><p className="mt-3 max-w-2xl text-muted">For employers, training providers, services and brands. You do not need to be a recruiter or post a job. Ads are always labelled "Sponsored", never change how jobs rank, and are reported with real, de-duplicated numbers.</p>
    <div className="mt-5 flex flex-wrap gap-3"><Link href="/advertise/register" className="btn btn-primary">Create an advertiser account</Link><Link href="/advertise/dashboard" className="btn btn-line">Advertiser sign in</Link></div>
    {cfg.discount_pct > 0 && <p className="notice notice-ok mt-4">{cfg.discount_label || "Introductory offer"}: {cfg.discount_pct}% off all placements.</p>}
    <h2 className="mt-8 text-2xl">Placements and prices</h2><div className="mt-3 grid gap-4 md:grid-cols-2">{(pl || []).map((p: any) => <div key={p.id} className="card p-5"><h3 className="text-xl">{p.name}</h3><p className="mt-1 text-3xl font-extrabold">{rupees(p.price_per_day_paise)}<span className="text-base font-semibold text-muted"> per day</span></p><p className="mt-1 text-sm text-muted">{p.min_days} to {p.max_days} days · limited to {p.max_concurrent} advertisers at a time</p><p className="mt-2 text-sm">{p.description}</p></div>)}{!pl?.length && <p className="text-sm text-muted">Placements will be listed here soon.</p>}</div>
    <h2 className="mt-8 text-2xl">How it works</h2><ol className="mt-3 grid gap-3 sm:grid-cols-4">{["Create your free advertiser account", "Build your ad and see the exact price", "Pay securely with Razorpay", "We review your ad, then it runs on your dates"].map((t, i) => <li key={i} className="card p-4 text-sm"><b className="text-brand-dark">Step {i + 1}</b><br />{t}</li>)}</ol>
    <p className="mt-6 text-sm text-muted">Prices are in Indian rupees, fixed per day, with no bidding and no auto-renewal. Every ad is reviewed first. Read the <Link href="/advertising-policy" className="underline">advertising policy</Link> and the <Link href="/refunds" className="underline">refund policy</Link>.</p></div>);
}
