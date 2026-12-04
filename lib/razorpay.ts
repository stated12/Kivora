import { createHmac, timingSafeEqual } from "crypto";
/** Razorpay helpers. Server only. The secret key never leaves the server. */
const env = (k: string) => (process.env[k] || "").trim().replace(/^["']|["']$/g, "");
export const rzpKeyId = () => env("RAZORPAY_KEY_ID");
export const rzpConfigured = () => !!(env("RAZORPAY_KEY_ID") && env("RAZORPAY_KEY_SECRET"));
const eq = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const hmac = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest("hex");
/** Signature the Checkout widget returns after a successful payment: HMAC_SHA256(order_id + "|" + payment_id). */
export const verifyCheckoutSignature = (orderId: string, paymentId: string, sig: string) => { const s = env("RAZORPAY_KEY_SECRET"); return !!(s && sig && eq(hmac(`${orderId}|${paymentId}`, s), sig)); };
/** Webhook signature: HMAC_SHA256 of the raw request body with the webhook secret. */
export const verifyWebhookSignature = (raw: string, sig: string | null) => { const s = env("RAZORPAY_WEBHOOK_SECRET"); return !!(s && sig && eq(hmac(raw, s), sig)); };
const auth = () => "Basic " + Buffer.from(`${env("RAZORPAY_KEY_ID")}:${env("RAZORPAY_KEY_SECRET")}`).toString("base64");
export async function createRzpOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
  const r = await fetch("https://api.razorpay.com/v1/orders", { method: "POST", headers: { Authorization: auth(), "Content-Type": "application/json" }, body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes }), cache: "no-store" });
  const j: any = await r.json().catch(() => ({})); if (!r.ok || !j.id) throw new Error(`${r.status}: ${j?.error?.description || "no detail"}`); return j as { id: string; amount: number; currency: string };
}
export async function fetchRzpPayment(paymentId: string) {
  const r = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: auth() }, cache: "no-store" }); if (!r.ok) return null; return (await r.json()) as any;
}
export const priceWithTax = (basePaise: number, tax: any) => { const rate = Number(tax?.rate_percent) || 0; if (!tax?.enabled || rate <= 0) return { total: basePaise, base: basePaise, tax: 0 }; if (tax.inclusive !== false) { const base = Math.round((basePaise * 100) / (100 + rate)); return { total: basePaise, base, tax: basePaise - base }; } const t = Math.round((basePaise * rate) / 100); return { total: basePaise + t, base: basePaise, tax: t }; };
/** Full refund of a captured payment (used when an admin rejects a paid press release). The refund webhook is idempotent with our own bookkeeping. */
export async function refundRzpPayment(paymentId: string, notes: Record<string, string> = {}) {
  const r = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, { method: "POST", headers: { Authorization: auth(), "Content-Type": "application/json" }, body: JSON.stringify({ speed: "normal", notes }), cache: "no-store" });
  const j: any = await r.json().catch(() => ({})); return r.ok && j.id ? { ok: true as const, id: j.id as string } : { ok: false as const, error: String(j?.error?.description || r.status) };
}
