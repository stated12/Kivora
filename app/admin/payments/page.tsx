import { db } from "@/lib/db";
import { getSetting } from "@/lib/jobs";
import { rupees, dateFmt } from "@/lib/format";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
import { saveTax } from "../actions";
import { rzpConfigured } from "@/lib/razorpay";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const tax = await getSetting<any>("tax", {});
  const { data: orders } = await db().from("orders").select("id,product_name,posts,amount_paise,status,created_at,paid_at,invoice_no,rzp_payment_id,org:kv_organisations(name)").order("created_at", { ascending: false }).limit(200);
  const paid = (orders || []).filter((o: any) => o.status === "paid"); const sum = paid.reduce((n: number, o: any) => n + o.amount_paise, 0);
  const { data: ev } = await db().from("webhook_events").select("id,type,received_at,result").order("received_at", { ascending: false }).limit(10);
  return (<div><h1 className="text-3xl">Payments</h1><Flash err={sp.e} ok={sp.ok} />
    <div className="mt-3 grid gap-3 sm:grid-cols-3"><div className="card p-4"><p className="label">Razorpay keys</p><p className="text-lg font-extrabold">{rzpConfigured() ? "Set" : "Missing"}</p></div><div className="card p-4"><p className="label">Paid orders</p><p className="text-3xl font-extrabold">{paid.length}</p></div><div className="card p-4"><p className="label">Collected (paid, not refunded)</p><p className="text-3xl font-extrabold">{rupees(sum)}</p></div></div>
    {!tax.enabled && <p className="notice notice-bad mt-3">Tax is switched off, so invoices show no GST. If you are registered for GST you must charge it: set it up below before real customers pay.</p>}
    <form action={saveTax} className="card mt-4 grid gap-3 p-4 sm:grid-cols-2"><h2 className="text-xl sm:col-span-2">Tax and invoice details</h2><label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="enabled" defaultChecked={!!tax.enabled} className="h-4 w-4" /> Charge GST</label><div><label className="label">GST rate %</label><input name="rate" type="number" step="0.01" defaultValue={tax.rate_percent ?? 18} className="input" /></div><label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="inclusive" defaultChecked={tax.inclusive !== false} className="h-4 w-4" /> Listed prices already include GST</label><div><label className="label">GSTIN</label><input name="gstin" defaultValue={tax.gstin || ""} className="input" /></div><div><label className="label">Legal business name</label><input name="legal_name" defaultValue={tax.legal_name || ""} className="input" /></div><div><label className="label">Business address</label><input name="address" defaultValue={tax.address || ""} className="input" /></div><div className="sm:col-span-2"><Submit className="btn btn-primary" pending="Saving...">Save</Submit></div></form>
    <h2 className="mt-6 text-2xl">Orders</h2><div className="mt-2 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs uppercase text-muted"><th className="py-2">Date</th><th>Organisation</th><th>Item</th><th>Amount</th><th>Status</th><th>Invoice</th></tr></thead><tbody>{(orders || []).map((o: any) => <tr key={o.id} className="border-t border-line"><td className="py-2">{dateFmt(o.paid_at || o.created_at)}</td><td>{o.org?.name}</td><td>{o.product_name} ({o.posts})</td><td>{rupees(o.amount_paise)}</td><td>{o.status}</td><td>{o.invoice_no || "-"}</td></tr>)}</tbody></table></div>
    <p className="mt-3 text-xs text-muted">Refunds are made in the Razorpay dashboard. The refund webhook then removes the unused posts automatically.</p>
    <h2 className="mt-6 text-xl">Latest webhook events</h2><ul className="mt-2 space-y-1 text-xs">{(ev || []).map((e: any) => <li key={e.id} className="card p-2">{e.type} · {dateFmt(e.received_at)} · {e.result || "pending"}</li>)}{!ev?.length && <li className="text-muted">None received yet.</li>}</ul></div>);
}
