import Link from "next/link";
import { requireAdvertiser } from "@/lib/session";
import { db } from "@/lib/db";
import { rupees, dateFmt } from "@/lib/format";
import { COUNTRIES } from "@/lib/world";
import { saveAdvertiser } from "../actions";
import AdvNav from "@/components/AdvNav";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "Billing", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const { adv } = await requireAdvertiser("/advertise/billing");
  const { data: orders } = await db().from("orders").select("id,product_name,amount_paise,status,paid_at,created_at,invoice_no").eq("advertiser_id", adv.id).order("created_at", { ascending: false }).limit(100);
  return (<div className="wrap max-w-3xl py-8"><AdvNav /><h1 className="mt-4 text-3xl">Billing</h1><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    <form action={saveAdvertiser} className="card mt-3 grid gap-3 p-5 sm:grid-cols-2"><h2 className="text-xl sm:col-span-2">Billing profile (shown on invoices)</h2>
      <div><label className="label">Advertising as</label><select name="kind" defaultValue={adv.kind} className="input"><option value="business">Business</option><option value="individual">Individual</option></select></div><div><label className="label">Business or brand name</label><input name="business_name" required defaultValue={adv.business_name} className="input" /></div>
      <div><label className="label">Contact person</label><input name="contact_name" required defaultValue={adv.contact_name} className="input" /></div><div><label className="label">Country</label><select name="country" defaultValue={adv.country} className="input">{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
      <div><label className="label">City</label><input name="city" defaultValue={adv.city || ""} className="input" /></div><div><label className="label">Website</label><input name="website" defaultValue={adv.website || ""} className="input" /></div>
      <div><label className="label">Billing address</label><input name="address" defaultValue={adv.address || ""} className="input" /></div><div><label className="label">Tax / GST number</label><input name="tax_id" defaultValue={adv.tax_id || ""} className="input" /></div>
      <div className="sm:col-span-2"><Submit className="btn btn-primary" pending="Saving...">Save</Submit></div></form>
    <h2 className="mt-6 text-2xl">Payment history</h2>{orders?.length ? <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs uppercase text-muted"><th className="py-2">Date</th><th>Campaign</th><th>Amount</th><th>Status</th><th>Invoice</th></tr></thead><tbody>{orders.map((o: any) => <tr key={o.id} className="border-t border-line"><td className="py-2">{dateFmt(o.paid_at || o.created_at)}</td><td>{o.product_name}</td><td>{rupees(o.amount_paise)}</td><td>{o.status === "created" ? "not completed" : o.status}</td><td>{o.invoice_no ? <Link className="underline" href={`/advertise/billing/invoice/${o.id}`}>{o.invoice_no}</Link> : "-"}</td></tr>)}</tbody></table></div> : <p className="mt-2 text-sm text-muted">No payments yet.</p>}</div>);
}
