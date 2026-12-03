import { notFound } from "next/navigation";
import { requireOrg } from "@/lib/session";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/jobs";
import { rupees, dateFmt } from "@/lib/format";
export const metadata = { title: "Invoice", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { orgs } = await requireOrg("/org/billing");
  const { data: o } = await db().from("orders").select("*, org:kv_organisations(name,city,state,country,registration_no)").eq("id", id).maybeSingle();
  if (!o || !orgs.some((x: any) => x.id === o.org_id) || !["paid", "refunded"].includes(o.status)) notFound();
  const tax = await getSetting<any>("tax", {}); const t = o.tax || {}; const hasTax = !!t.enabled && (t.tax_paise || 0) > 0; const seller = [tax.legal_name || process.env.NEXT_PUBLIC_BUSINESS_NAME, tax.address || process.env.NEXT_PUBLIC_BUSINESS_ADDRESS].filter(Boolean);
  return (<div className="wrap max-w-2xl py-10 print:py-0"><div className="card p-6"><div className="flex justify-between"><h1 className="text-2xl">{hasTax ? "Tax invoice" : "Invoice"}</h1><p className="text-right text-sm"><b>{o.invoice_no}</b><br />{dateFmt(o.paid_at)}</p></div>
    <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2"><div><p className="label">From</p><p className="font-bold">{seller[0] || "Kivora"}</p>{seller[1] && <p>{seller[1]}</p>}{tax.gstin && <p>GSTIN: {tax.gstin}</p>}</div><div><p className="label">Billed to</p><p className="font-bold">{o.org?.name}</p><p>{[o.org?.city, o.org?.state, o.org?.country].filter(Boolean).join(", ")}</p>{o.org?.registration_no && <p>Reg. no: {o.org.registration_no}</p>}</div></div>
    <table className="mt-5 w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted"><th className="py-2">Description</th><th className="text-right">Amount</th></tr></thead><tbody><tr className="border-t border-line"><td className="py-2">{o.product_name}: {o.posts} job post{o.posts > 1 ? "s" : ""}, valid {o.valid_days} days (digital service)</td><td className="text-right">{rupees(hasTax ? t.base_paise : o.amount_paise)}</td></tr>{hasTax && <tr className="border-t border-line"><td className="py-2">GST @ {t.rate_percent}%</td><td className="text-right">{rupees(t.tax_paise)}</td></tr>}<tr className="border-t border-line font-extrabold"><td className="py-2">Total paid</td><td className="text-right">{rupees(o.amount_paise)}</td></tr></tbody></table>
    <p className="mt-4 text-xs text-muted">Paid online via Razorpay. Payment id: {o.rzp_payment_id}. {o.status === "refunded" ? "This payment has been refunded." : ""} {!hasTax && "No tax is charged on this invoice."}</p></div><p className="mt-3 text-center text-xs text-muted print:hidden">Use your browser's Print / Save as PDF.</p></div>);
}
