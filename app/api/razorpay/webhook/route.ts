import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/razorpay";
export const dynamic = "force-dynamic";
/** Razorpay webhook. Signature checked on the raw body. Each event id is processed once, so retries are safe. */
export async function POST(req: Request) {
  const raw = await req.text(); if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) return NextResponse.json({ error: "bad signature" }, { status: 400 });
  let ev: any; try { ev = JSON.parse(raw); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const id = req.headers.get("x-razorpay-event-id") || `${ev.event}:${ev.payload?.payment?.entity?.id || ev.payload?.refund?.entity?.id || ev.created_at}`;
  const { error: dup } = await db().from("webhook_events").insert({ id, type: String(ev.event || "").slice(0, 60), payload: ev }); if (dup) { if (/duplicate|unique/i.test(dup.message)) return NextResponse.json({ ok: true, duplicate: true }); return NextResponse.json({ error: "could not record" }, { status: 500 }); }
  let result = "ignored";
  try {
    const pay = ev.payload?.payment?.entity;
    if ((ev.event === "payment.captured" || ev.event === "order.paid") && pay?.order_id) { const { data } = await db().rpc("fulfil_order", { p_rzp_order: pay.order_id, p_payment: pay.id, p_amount: pay.amount, p_currency: pay.currency }); result = JSON.stringify(data || {}).slice(0, 200); }
    else if (ev.event === "payment.failed" && pay?.order_id) { await db().from("orders").update({ status: "failed", meta: { failed: pay.error_description || "failed" } }).eq("rzp_order_id", pay.order_id).eq("status", "created"); result = "failed recorded"; }
    else if ((ev.event === "refund.processed" || ev.event === "refund.created") && ev.payload?.refund?.entity?.payment_id) { if (ev.event === "refund.processed") { const { data } = await db().rpc("refund_order", { p_payment: ev.payload.refund.entity.payment_id }); result = JSON.stringify(data || {}).slice(0, 200); } else result = "refund started"; }
    await db().from("webhook_events").update({ processed_at: new Date().toISOString(), result }).eq("id", id);
    return NextResponse.json({ ok: true });
  } catch (e: any) { await db().from("webhook_events").delete().eq("id", id); return NextResponse.json({ error: "processing failed" }, { status: 500 }); } // deleting lets Razorpay's retry run again
}
