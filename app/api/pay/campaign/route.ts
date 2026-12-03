import { NextResponse } from "next/server";
import { getProfile } from "@/lib/session";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/jobs";
import { allow } from "@/lib/ratelimit";
import { createRzpOrder, rzpConfigured, rzpKeyId, priceWithTax } from "@/lib/razorpay";
export const dynamic = "force-dynamic";
/** Creates a Razorpay order for a campaign. The amount is the price frozen on the campaign by the database, plus tax from settings. */
export async function POST(req: Request) {
  const p = await getProfile(); if (!p) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!rzpConfigured()) return NextResponse.json({ error: "Payments are not switched on yet." }, { status: 503 });
  if (!(await allow("pay_campaign", 12, 600, p.id))) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  const b: any = await req.json().catch(() => ({})); const cid = String(b.campaignId || "").slice(0, 40);
  const { data: c } = await db().from("campaigns").select("id,name,status,price,amount_paise,placement_id,advertiser_id,advertiser:kv_advertisers(user_id,status)").eq("id", cid).maybeSingle();
  if (!c || c.advertiser?.user_id !== p.id) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  if (c.advertiser.status !== "active") return NextResponse.json({ error: "This advertiser account is suspended." }, { status: 403 });
  if (c.status !== "pending_payment" || !c.price?.net_paise || c.price.net_paise !== c.amount_paise) return NextResponse.json({ error: "This campaign is not ready for payment. Review it and submit it again." }, { status: 409 });
  const taxCfg = await getSetting<any>("tax", {}); const price = priceWithTax(c.amount_paise, taxCfg);
  const { data: ord, error } = await db().from("orders").insert({ kind: "campaign", campaign_id: c.id, advertiser_id: c.advertiser_id, user_id: p.id, product_id: c.placement_id, product_name: `Campaign: ${c.name}`.slice(0, 100), posts: 0, valid_days: 0, amount_paise: price.total, currency: "INR", tax: { ...taxCfg, base_paise: price.base, tax_paise: price.tax, snapshot: c.price } }).select("id").single();
  if (error || !ord) return NextResponse.json({ error: "Could not start the payment. Please try again." }, { status: 500 });
  try {
    const r = await createRzpOrder(price.total, ord.id, { kivora_order: ord.id, campaign: c.id, kind: "campaign" });
    await db().from("orders").update({ rzp_order_id: r.id, receipt: ord.id }).eq("id", ord.id);
    await db().from("campaigns").update({ current_order_id: ord.id }).eq("id", c.id).eq("status", "pending_payment");
    return NextResponse.json({ orderId: r.id, keyId: rzpKeyId(), amount: price.total, currency: "INR", description: `Kivora Promote: ${c.name}`.slice(0, 100), prefill: { name: p.full_name || "", email: p.email || "", contact: p.phone || "" } });
  } catch (e: any) { await db().from("orders").update({ status: "failed", meta: { error: String(e?.message || e).slice(0, 200) } }).eq("id", ord.id); return NextResponse.json({ error: "The payment provider could not start the payment. Please try again." }, { status: 502 }); }
}
