import Link from "next/link";
import { requireOrg } from "@/lib/session";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/jobs";
import { rupees, dateFmt } from "@/lib/format";
import Flash from "@/components/Flash";
import BuyButton from "@/components/BuyButton";
import { rzpConfigured, priceWithTax } from "@/lib/razorpay";
export const metadata = { title: "Billing and posts" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; plan?: string }> }) {
  const sp = await searchParams; const { org } = await requireOrg("/org/billing");
  const [plans, tax, { data: ents }, { data: orders }] = await Promise.all([getSetting<any[]>("plans", []), getSetting<any>("tax", {}), db().from("entitlements").select("quantity,used,expires_at,created_at").eq("org_id", org.id).order("created_at", { ascending: false }), db().from("orders").select("id,product_name,posts,amount_paise,status,created_at,paid_at,invoice_no").eq("org_id", org.id).order("created_at", { ascending: false }).limit(50)]);
  const now = Date.now(); const left = (ents || []).filter((e: any) => !e.expires_at || new Date(e.expires_at).getTime() > now).reduce((n: number, e: any) => n + Math.max(0, e.quantity - e.used), 0);
  const avail = plans.filter((p) => p.price_paise > 0 && (!p.kinds || p.kinds.includes(org.kind)));
  return (<div className="wrap py-8"><h1 className="text-3xl">Billing and posts</h1><p className="mt-1 text-sm text-muted">{org.name}</p><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    <div className="card mt-4 p-5"><p className="label">Purchased posts you can still use</p><p className="text-4xl font-extrabold">{left}</p><p className="text-sm text-muted">A post is used only when a job is successfully published. Unused posts expire on the date shown on each pack. Nothing renews automatically.</p></div>
    <h2 className="mt-8 text-2xl">Buy posts</h2>{!rzpConfigured() && <p className="notice notice-bad mt-2">Online payment is not switched on yet.</p>}
    <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{avail.map((p) => { const t = priceWithTax(p.price_paise, tax); return (<div key={p.id} className={`card flex flex-col p-5 ${sp.plan === p.id ? "border-brand" : ""}`}><h3 className="text-lg">{p.name}</h3><p className="mt-1 text-3xl font-extrabold">{rupees(t.total)}</p><p className="text-xs text-muted">{rupees(Math.round(t.total / p.posts))} per post{tax.enabled ? (tax.inclusive !== false ? ", incl. GST" : ", GST extra shown at checkout total") : ""}</p><p className="mt-2 grow text-sm">{p.note}</p><div className="mt-3"><BuyButton plan={p.id} orgId={org.id} label="Buy now" /></div></div>); })}</div>
    <p className="mt-3 text-xs text-muted">Payments are processed by Razorpay (cards, UPI, netbanking, wallets). Prices are in Indian rupees. Read the <Link href="/refunds" className="underline">refund policy</Link>.</p>
    <h2 className="mt-8 text-2xl">Payment history</h2>{orders?.length ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs uppercase text-muted"><th className="py-2">Date</th><th>Item</th><th>Amount</th><th>Status</th><th>Invoice</th></tr></thead><tbody>{orders.map((o: any) => <tr key={o.id} className="border-t border-line"><td className="py-2">{dateFmt(o.paid_at || o.created_at)}</td><td>{o.product_name} ({o.posts})</td><td>{rupees(o.amount_paise)}</td><td>{o.status}</td><td>{o.status === "paid" || o.status === "refunded" ? <Link href={`/org/billing/invoice/${o.id}`} className="underline">{o.invoice_no}</Link> : "-"}</td></tr>)}</tbody></table></div> : <p className="mt-2 text-sm text-muted">No payments yet.</p>}</div>);
}
