import { NextResponse } from "next/server";
import { getProfile } from "@/lib/session";
import { db } from "@/lib/db";
import { verifyCheckoutSignature, fetchRzpPayment } from "@/lib/razorpay";
export const dynamic = "force-dynamic";
/** Called by the browser right after Checkout. We check the signature, then ask Razorpay itself for the payment, and only then grant the posts. */
export async function POST(req: Request) {
  const p = await getProfile(); if (!p) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const b: any = await req.json().catch(() => ({})); const orderId = String(b.orderId || ""), paymentId = String(b.paymentId || ""), sig = String(b.signature || "");
  if (!verifyCheckoutSignature(orderId, paymentId, sig)) return NextResponse.json({ error: "Payment signature check failed." }, { status: 400 });
  const { data: ord } = await db().from("orders").select("id,org_id,user_id").eq("rzp_order_id", orderId).maybeSingle(); if (!ord || ord.user_id !== p.id) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const pay = await fetchRzpPayment(paymentId); if (!pay || pay.order_id !== orderId) return NextResponse.json({ error: "Could not confirm the payment with Razorpay yet." }, { status: 502 });
  if (pay.status !== "captured") return NextResponse.json({ ok: true, pending: true });
  const { data } = await db().rpc("fulfil_order", { p_rzp_order: orderId, p_payment: paymentId, p_amount: pay.amount, p_currency: pay.currency });
  return NextResponse.json(data?.ok ? { ok: true } : { error: "Payment received but could not be applied. Contact support with your payment id." }, { status: data?.ok ? 200 : 409 });
}
