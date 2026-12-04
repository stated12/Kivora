import { createHmac } from "crypto";
import { db } from "./db";
import { SITE_URL, supabaseService } from "./env";
const KEY = () => (process.env.BREVO_API_KEY || "").trim();
const RKEY = () => (process.env.RESEND_API_KEY || "").trim();
export const emailConfigured = () => (!!KEY() || !!RKEY()) && !!(process.env.EMAIL_FROM || "").trim();
const DAILY_CAP = Number(process.env.EMAIL_DAILY_CAP || 250), USER_CAP = 8;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
export const unsubToken = (uid: string) => createHmac("sha256", supabaseService() || "dev").update(`unsub.${uid}`).digest("hex").slice(0, 32);
const unsubUrl = (uid: string) => `${SITE_URL}/email/unsubscribe?u=${uid}&t=${unsubToken(uid)}`;
/** Sends one email through Brevo. Never throws: email is a bonus on top of in-app notifications, so a failure must not break the action. Respects opt-out and daily caps. */
export async function emailUser(userId: string, o: { subject: string; heading?: string; body?: string; href?: string; cta?: string; kind: string }) {
  try {
    if (!emailConfigured()) return false;
    const { data: p } = await db().from("profiles").select("email,full_name,email_optout").eq("id", userId).maybeSingle(); if (!p?.email || p.email_optout) return false;
    const since = new Date(Date.now() - 86400000).toISOString();
    const [{ count: all }, { count: mine }] = await Promise.all([db().from("email_log").select("id", { count: "exact", head: true }).gte("created_at", since).eq("ok", true), db().from("email_log").select("id", { count: "exact", head: true }).gte("created_at", since).eq("user_id", userId).eq("ok", true)]);
    if ((all || 0) >= DAILY_CAP || (mine || 0) >= USER_CAP) return false;
    const link = o.href ? (o.href.startsWith("http") ? o.href : SITE_URL + o.href) : null; const biz = process.env.NEXT_PUBLIC_BUSINESS_NAME || "Kivora";
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0f2542"><h2 style="margin:0 0 12px">${esc(o.heading || o.subject)}</h2>${o.body ? `<p style="line-height:1.5;white-space:pre-line">${esc(o.body)}</p>` : ""}${link ? `<p><a href="${link}" style="background:#f58a07;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold;display:inline-block">${esc(o.cta || "Open on Kivora")}</a></p>` : ""}<hr style="border:none;border-top:1px solid #e3e8f0;margin:24px 0"/><p style="font-size:12px;color:#5b6b82">You get this because you have a Kivora account. <a href="${unsubUrl(userId)}">Stop these emails</a>. Sent by ${esc(biz)}.</p></div>`;
    const fromName = process.env.EMAIL_FROM_NAME || "Kivora"; const subject = o.subject.slice(0, 150);
    const r = RKEY() && !KEY()
      ? await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${RKEY()}`, "content-type": "application/json" }, body: JSON.stringify({ from: `${fromName} <${process.env.EMAIL_FROM}>`, to: [p.email], subject, html, headers: { "List-Unsubscribe": `<${unsubUrl(userId)}>` } }) })
      : await fetch("https://api.brevo.com/v3/smtp/email", { method: "POST", headers: { "api-key": KEY(), "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ sender: { name: process.env.EMAIL_FROM_NAME || "Kivora", email: process.env.EMAIL_FROM }, to: [{ email: p.email, name: p.full_name || undefined }], subject: o.subject.slice(0, 150), htmlContent: html, headers: { "List-Unsubscribe": `<${unsubUrl(userId)}>` } }) });
    const ok = r.ok; await db().from("email_log").insert({ user_id: userId, kind: o.kind, ok, detail: ok ? null : `${r.status} ${(await r.text().catch(() => "")).slice(0, 160)}` }); return ok;
  } catch (e: any) { console.error("[email]", e?.message || e); return false; }
}
