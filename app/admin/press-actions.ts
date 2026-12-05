"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { clean, cleanLong, num } from "@/lib/format";
import { notify, audit } from "@/lib/notify";
import { refundRzpPayment, rzpConfigured } from "@/lib/razorpay";
const bounce = (path: string, msg: string, ok = false): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${ok ? "ok" : "e"}=${encodeURIComponent(msg)}`);
const done = () => { revalidatePath("/press"); revalidatePath("/press/pricing"); revalidatePath("/"); };
async function reviewPressAs(fd: FormData, act: string) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), note = clean(fd.get("note"), 400) || null; const P = "/admin/press";
  if (!["approve", "reject", "takedown"].includes(act)) bounce(P, "Unknown action."); if (act !== "approve" && !note) bounce(P, "Give a reason for the person.");
  const { data } = await db().rpc("press_set_status", { p_id: id, p_to: act === "approve" ? "approved" : act === "reject" ? "rejected" : "withdrawn", p_admin: a.id, p_note: note }); if (!data?.ok) { const { data: cur } = await db().from("press_releases").select("status,slug").eq("id", id).maybeSingle(); const st = cur?.status; bounce(P, !cur ? "That release was not found. Refresh the page." : st === "approved" && act === "approve" ? "Already approved and live. See the Published list below." : st === "approved" ? "It is live. Use Take down in the Published list." : `It is already ${st}. Refresh the page.`, st === "approved" && act === "approve"); }
  if (act === "approve") { await notify(data.user_id, { title: "Your press release is live", body: data.title, href: `/press/${data.slug}`, email: true }); done(); bounce(P, "Approved and published.", true); }
  let refundMsg = "";
  if (act === "reject" && data.paid && data.order_id) {
    const { data: o } = await db().from("orders").select("rzp_payment_id,status").eq("id", data.order_id).maybeSingle();
    if (o?.rzp_payment_id && o.status === "paid" && rzpConfigured()) { const rf = await refundRzpPayment(o.rzp_payment_id, { reason: "press release not approved", release: id }); if (rf.ok) { await db().rpc("refund_order", { p_payment: o.rzp_payment_id }); refundMsg = " Full refund issued."; } else refundMsg = ` Refund FAILED (${rf.error}). Refund payment ${o.rzp_payment_id} in the Razorpay dashboard.`; } else refundMsg = " Paid release: refund it in the Razorpay dashboard.";
  }
  await notify(data.user_id, { title: act === "reject" ? "Your press release was not approved" : "Your press release was taken down", body: note || undefined, href: `/press/mine/${id}`, email: true }); done(); bounce(P, (act === "reject" ? "Rejected." : "Taken down.") + refundMsg, !refundMsg.includes("FAILED"));
}
export async function approvePress(fd: FormData) { return reviewPressAs(fd, "approve"); }
export async function rejectPress(fd: FormData) { return reviewPressAs(fd, "reject"); }
export async function takedownPress(fd: FormData) { return reviewPressAs(fd, "takedown"); }
function planFields(fd: FormData) {
  const n = (k: string, d: number, lo = 0, hi = 100000) => Math.min(hi, Math.max(lo, Math.round(num(fd.get(k)) ?? d))); const rupees = num(fd.get("price")); const maxm = num(fd.get("max_per_month"));
  return { name: clean(fd.get("name"), 60), tagline: clean(fd.get("tagline"), 100) || null, description: cleanLong(fd.get("description"), 400) || null, price_paise: Math.round(Math.max(0, rupees ?? 0) * 100), active: fd.get("active") === "on", highlight: fd.get("highlight") === "on", sort: n("sort", 0, -1000, 1000), max_per_month: maxm && maxm > 0 ? Math.round(maxm) : null, visible_days: n("visible_days", 365, 1, 3650), featured_days: n("featured_days", 0, 0, 3650), homepage_days: n("homepage_days", 0, 0, 3650), priority_review: fd.get("priority_review") === "on", analytics: clean(fd.get("analytics"), 6) === "full" ? "full" : "views", max_words: n("max_words", 600, 100, 5000), max_images: n("max_images", 0, 0, 5), cta_label: clean(fd.get("cta_label"), 40) || null, updated_at: new Date().toISOString() };
}
export async function savePlan(fd: FormData) {
  const a = await requireAdmin(); const P = "/admin/press/plans"; const code = clean(fd.get("code"), 30).toLowerCase(), isNew = fd.get("new") === "1"; const f = planFields(fd); if (!/^[a-z0-9-]{2,30}$/.test(code)) bounce(P, "Plan code: 2 to 30 letters, numbers or dashes."); if (f.name.length < 2) bounce(P, "Give the plan a name.");
  const { error } = isNew ? await db().from("press_plans").insert({ code, ...f }) : await db().from("press_plans").update(f).eq("code", code); if (error) bounce(P, /duplicate/i.test(error.message) ? "That plan code already exists." : "Could not save: " + error.message.slice(0, 100));
  if (isNew) { const { data: b } = await db().from("press_benefits").select("id"); if (b?.length) await db().from("press_plan_benefits").upsert(b.map((x: any) => ({ plan_code: code, benefit_id: x.id, included: false })), { onConflict: "plan_code,benefit_id", ignoreDuplicates: true }); }
  await audit(a.id, isNew ? "press_plan_created" : "press_plan_saved", code, f); done(); bounce(P, isNew ? "Plan created. Tick its benefits below." : "Saved. It is live on the pricing page now.", true);
}
export async function deletePlan(fd: FormData) {
  const a = await requireAdmin(); const code = clean(fd.get("code"), 30); const { count } = await db().from("press_releases").select("id", { count: "exact", head: true }).eq("plan_code", code); if (count) bounce("/admin/press/plans", `${count} release(s) used this plan, so it cannot be deleted. Deactivate it instead.`);
  const { error } = await db().from("press_plans").delete().eq("code", code); await audit(a.id, "press_plan_deleted", code); done(); bounce("/admin/press/plans", error ? "Could not delete." : "Plan deleted.", !error);
}
export async function saveMatrix(fd: FormData) {
  const a = await requireAdmin(); const code = clean(fd.get("code"), 30); const { data: b } = await db().from("press_benefits").select("id"); const rows = (b || []).map((x: any) => ({ plan_code: code, benefit_id: x.id, included: fd.get(`inc_${x.id}`) === "on", note: clean(fd.get(`note_${x.id}`), 40) || null }));
  const { error } = await db().from("press_plan_benefits").upsert(rows, { onConflict: "plan_code,benefit_id" }); await audit(a.id, "press_matrix_saved", code); done(); bounce("/admin/press/plans", error ? "Could not save benefits." : `Benefits saved for ${code}.`, !error);
}
export async function saveBenefit(fd: FormData) {
  const a = await requireAdmin(); const id = clean(fd.get("id"), 40), label = clean(fd.get("label"), 120); if (label.length < 3) bounce("/admin/press/plans", "Write the benefit.");
  const row = { label, detail: clean(fd.get("detail"), 200) || null, sort: Math.round(num(fd.get("sort")) ?? 0), active: fd.get("active") === "on" };
  if (id) await db().from("press_benefits").update(row).eq("id", id); else { const { data: nb } = await db().from("press_benefits").insert({ ...row, active: true }).select("id").single(); const { data: pl } = await db().from("press_plans").select("code"); if (nb && pl?.length) await db().from("press_plan_benefits").insert(pl.map((p: any) => ({ plan_code: p.code, benefit_id: nb.id, included: false }))); }
  await audit(a.id, "press_benefit_saved", id || label); done(); bounce("/admin/press/plans", "Benefit saved.", true);
}
export async function deleteBenefit(fd: FormData) { const a = await requireAdmin(); await db().from("press_benefits").delete().eq("id", clean(fd.get("id"), 40)); await audit(a.id, "press_benefit_deleted", clean(fd.get("id"), 40)); done(); bounce("/admin/press/plans", "Benefit removed from every plan.", true); }
export async function saveCoupon(fd: FormData) {
  const a = await requireAdmin(); const P = "/admin/press/coupons"; const code = clean(fd.get("code"), 24).toUpperCase(); if (!/^[A-Z0-9_-]{3,24}$/.test(code)) bounce(P, "Code: 3 to 24 letters, numbers, dash or underscore.");
  const kind = clean(fd.get("kind"), 8), raw = num(fd.get("value")); if (!raw || raw <= 0) bounce(P, "Enter the discount value."); const val = raw as number; if (kind === "percent" && val > 100) bounce(P, "Percent cannot exceed 100.");
  const plans = fd.getAll("plans").map((x) => clean(x, 30)).filter(Boolean); const mr = num(fd.get("max_redemptions")); const vf = clean(fd.get("valid_from"), 10) || null, vt = clean(fd.get("valid_to"), 10) || null;
  const { error } = await db().from("press_coupons").insert({ code, label: clean(fd.get("label"), 60) || null, percent_off: kind === "percent" ? Math.round(val) : null, amount_off_paise: kind === "amount" ? Math.round(val * 100) : null, plan_codes: plans, valid_from: vf, valid_to: vt, max_redemptions: mr && mr > 0 ? Math.round(mr) : null });
  await audit(a.id, "press_coupon_created", code); bounce(P, error ? (/duplicate/i.test(error.message) ? "That code already exists." : "Could not save: " + error.message.slice(0, 80)) : "Coupon created.", !error);
}
export async function toggleCoupon(fd: FormData) { const a = await requireAdmin(); const code = clean(fd.get("code"), 24); await db().from("press_coupons").update({ active: fd.get("to") === "on" }).eq("code", code); await audit(a.id, "press_coupon_toggled", code); bounce("/admin/press/coupons", "Updated.", true); }
export async function deleteCoupon(fd: FormData) { const a = await requireAdmin(); const code = clean(fd.get("code"), 24); const { error } = await db().from("press_coupons").delete().eq("code", code); await audit(a.id, "press_coupon_deleted", code); bounce("/admin/press/coupons", error ? "Used coupons cannot be deleted. Deactivate it instead." : "Deleted.", !error); }
