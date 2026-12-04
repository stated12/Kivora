"use client";
import { useState } from "react";
declare global { interface Window { Razorpay?: any } }
const load = () => new Promise<boolean>((res) => { if (window.Razorpay) return res(true); const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = () => res(true); s.onerror = () => res(false); document.body.appendChild(s); });
export default function BuyButton({ plan, orgId, campaignId, pressId, label, className }: { plan?: string; orgId?: string; campaignId?: string; pressId?: string; label: string; className?: string }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  async function go() {
    setBusy(true); setMsg("");
    try {
      if (!(await load())) throw new Error("Could not load the payment window. Check your connection.");
      const r = await fetch(pressId ? "/api/pay/press" : campaignId ? "/api/pay/campaign" : "/api/pay/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pressId ? { pressId } : campaignId ? { campaignId } : { plan, orgId }) }); const o = await r.json(); if (!r.ok) throw new Error(o.error || "Could not start payment.");
      const rz = new window.Razorpay({ key: o.keyId, amount: o.amount, currency: o.currency, name: "Kivora", description: o.description, order_id: o.orderId, prefill: o.prefill, theme: { color: "#f58a07" },
        handler: async (resp: any) => { setMsg("Confirming your payment..."); const v = await fetch("/api/pay/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: resp.razorpay_order_id, paymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature }) }); const j = await v.json().catch(() => ({})); window.location.href = (pressId ? `/press/mine/${pressId}?` : campaignId ? `/advertise/campaigns/${campaignId}?` : "/org/billing?") + (j.ok ? (j.pending ? "ok=Payment+received.+It+will+show+here+in+a+minute." : "ok=" + (pressId ? "Payment+verified.+Your+release+is+now+in+editorial+review." : campaignId ? "Payment+verified.+Your+campaign+is+now+in+review." : "Payment+successful.+Your+posts+are+ready.") + "") : "e=" + encodeURIComponent(j.error || "Payment could not be confirmed. If money was taken it will be applied or refunded; contact support with your payment id.")); },
        modal: { ondismiss: () => { setBusy(false); setMsg("Payment window closed. Nothing was charged."); } } });
      rz.on("payment.failed", (e: any) => { setMsg(e?.error?.description || "Payment failed. You were not charged for a failed payment."); setBusy(false); }); rz.open();
    } catch (e: any) { setMsg(e.message || "Something went wrong."); setBusy(false); }
  }
  return (<div><button type="button" onClick={go} disabled={busy} className={className || "btn btn-primary w-full"}>{busy ? "Please wait..." : label}</button>{msg && <p role="status" className="mt-1 text-xs font-semibold text-muted">{msg}</p>}</div>);
}
