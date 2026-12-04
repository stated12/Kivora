import { NextResponse } from "next/server";
import { getProfile } from "@/lib/session";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/jobs";
import { allow } from "@/lib/ratelimit";
import { createRzpOrder, rzpConfigured, rzpKeyId, priceWithTax } from "@/lib/razorpay";
export const dynamic = "force-dynamic";
/** Creates a Razorpay order for a press release. The amount is the net price frozen on the release by the database, plus tax from settings. */
export async function POST(req: Request) {
  const p = await getProfile(); if (!p) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!rzpConfigured()) return NextResponse.json({ error: "Payments are not switched on yet." }, { status: 503 });
  if (!(await allow("pay_press", 12, 600, p.id))) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  const b: any = await req.json().catch(() => ({})); const rid = String(b.pressId || "").slice(0, 40);
  const { data: r } = await db().from("press_releases").select("id,user_id,title,status,plan_code,amount_paise,price").eq("id", rid).maybeSingle();
  if (!r || r.user_id !== p.id) return NextResponse.json({ error: "Release not found." }, { status: 404 });
  if (r.status !== "awaiting_payment" || !(r.amount_paise > 0) || r.price?.net_paise !== r.amount_paise) return NextResponse.json({ error: "This release is not waiting for payment." }, { status: 409 });
  const taxCfg = await getSetting<any>("tax", {}); const price = priceWithTax(r.amount_paise, taxCfg);
  const { data: ord, error } = await db().from("orders").insert({ kind: "press", press_id: r.id, user_id: p.id, product_id: r.plan_code, product_name: `Press: ${r.title}`.slice(0, 100), posts: 0, valid_days: 0, amount_paise: price.total, currency: "INR", tax: { ...taxCfg, base_paise: price.base, tax_paise: price.tax, snapshot: r.price } }).select("id").single();
  if (error || !ord) return NextResponse.json({ error: "Could not start the payment. Please try again." }, { status: 500 });
  try {
    const z = await createRzpOrder(price.total, ord.id, { kivora_order: ord.id, press: r.id, kind: "press" });
    await db().from("orders").update({ rzp_order_id: z.id, receipt: ord.id }).eq("id", ord.id); await db().from("press_releases").update({ order_id: ord.id }).eq("id", r.id).eq("status", "awaiting_payment");
    return NextResponse.json({ orderId: z.id, keyId: rzpKeyId(), amount: price.total, currency: "INR", description: `Kivora Press: ${r.title}`.slice(0, 100), prefill: { name: p.full_name || "", email: p.email || "", contact: p.phone || "" } });
  } catch (e: any) { await db().from("orders").update({ status: "failed", meta: { error: String(e?.message || e).slice(0, 200) } }).eq("id", ord.id); return NextResponse.json({ error: "The payment provider could not start the payment. Please try again." }, { status: 502 }); }
}
