import { NextResponse } from "next/server";
import { getProfile } from "@/lib/session";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/jobs";
import { allow } from "@/lib/ratelimit";
import { createRzpOrder, rzpConfigured, rzpKeyId, priceWithTax } from "@/lib/razorpay";
export const dynamic = "force-dynamic";
/** Creates a Razorpay order. The price always comes from our own settings, never from the browser. */
export async function POST(req: Request) {
  const p = await getProfile(); if (!p) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!rzpConfigured()) return NextResponse.json({ error: "Payments are not switched on yet." }, { status: 503 });
  if (!(await allow("pay_order", 12, 600, p.id))) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  const b: any = await req.json().catch(() => ({})); const planId = String(b.plan || "").slice(0, 40), orgId = String(b.orgId || "").slice(0, 40);
  const { data: mem } = await db().from("org_members").select("role").eq("org_id", orgId).eq("user_id", p.id).maybeSingle(); if (!mem || !["owner", "admin"].includes(mem.role)) return NextResponse.json({ error: "Only an owner or admin of the organisation can buy." }, { status: 403 });
  const { data: org } = await db().from("organisations").select("id,kind,name").eq("id", orgId).maybeSingle(); if (!org) return NextResponse.json({ error: "Organisation not found." }, { status: 404 });
  const plans = await getSetting<any[]>("plans", []); const plan = plans.find((x) => x.id === planId && x.price_paise > 0 && x.posts > 0 && (!x.kinds || x.kinds.includes(org.kind))); if (!plan) return NextResponse.json({ error: "That plan is not available for your organisation." }, { status: 400 });
  const taxCfg = await getSetting<any>("tax", {}); const price = priceWithTax(plan.price_paise, taxCfg);
  const { data: ord, error } = await db().from("orders").insert({ org_id: org.id, user_id: p.id, product_id: plan.id, product_name: plan.name, posts: plan.posts, valid_days: plan.valid_days || 30, amount_paise: price.total, currency: "INR", tax: { ...taxCfg, base_paise: price.base, tax_paise: price.tax } }).select("id").single();
  if (error || !ord) return NextResponse.json({ error: "Could not start the payment. Please try again." }, { status: 500 });
  try {
    const r = await createRzpOrder(price.total, ord.id, { kivora_order: ord.id, org: org.id, plan: plan.id });
    await db().from("orders").update({ rzp_order_id: r.id, receipt: ord.id }).eq("id", ord.id);
    return NextResponse.json({ orderId: r.id, keyId: rzpKeyId(), amount: price.total, currency: "INR", description: `${plan.name}: ${plan.posts} job post${plan.posts > 1 ? "s" : ""}`, prefill: { name: p.full_name || "", email: p.email || "", contact: p.phone || "" } });
  } catch (e: any) { await db().from("orders").update({ status: "failed", meta: { error: String(e?.message || e).slice(0, 200) } }).eq("id", ord.id); const m = String(e?.message || e).slice(0, 160); return NextResponse.json({ error: `The payment provider refused to start the payment (${m}). ${/^401/.test(m) ? "The Razorpay key id and secret do not match or are for a different mode. Re-check them in Vercel and redeploy." : ""}` }, { status: 502 }); }
}
