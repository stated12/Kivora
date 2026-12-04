import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requestClaim } from "./actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "Claim this company page", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { slug } = await params; const sp = await searchParams; const p = await requireUser(`/companies/${slug}/claim`); const { data: o } = await db().from("organisations").select("name,claimed,website").eq("slug", slug).maybeSingle(); if (!o) notFound();
  return (<div className="wrap max-w-xl py-10"><h1 className="text-3xl">Claim {o.name}</h1><p className="mt-2 text-muted">Jobs from this company were collected from a licensed job feed. If you work there and want to manage the page, post jobs and receive applications directly, request to claim it. We review every request by hand.</p><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    {o.claimed ? <p className="notice notice-info mt-3">This page has already been claimed. <Link href={`/companies/${slug}`} className="underline">Back to company</Link></p> : <form action={requestClaim} className="card mt-3 space-y-3 p-5"><input type="hidden" name="slug" value={slug} /><div><label className="label">Your work email *</label><input name="work_email" type="email" required defaultValue={p.email || ""} className="input" /><p className="mt-1 text-xs text-muted">Use an address on the company&apos;s own domain{o.website ? ` (${o.website.replace(/^https?:\/\//, "")})` : ""}. Claims from free email addresses are much harder to approve.</p></div><div><label className="label">Your role *</label><input name="role_title" required maxLength={80} className="input" placeholder="e.g. HR manager" /></div><div><label className="label">Anything that helps us check (optional)</label><textarea name="note" maxLength={500} rows={3} className="input" /></div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" required className="mt-1 h-4 w-4" /> I confirm I am authorised to represent this company.</label><Submit className="btn btn-primary w-full" pending="Sending...">Request to claim</Submit></form>}</div>);
}
