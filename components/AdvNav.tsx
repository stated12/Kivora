import Link from "next/link";
export default function AdvNav() {
  return <nav className="flex flex-wrap gap-2 border-b border-line pb-3 text-sm font-bold">{[["/advertise/dashboard", "Campaigns"], ["/advertise/campaigns/new", "New campaign"], ["/advertise/billing", "Billing"], ["/advertising-policy", "Ad policy"]].map(([h, l]) => <Link key={h} href={h} className="chip">{l}</Link>)}</nav>;
}
