import { ADV_CATEGORIES } from "@/lib/ads";
import Link from "next/link";
import { COUNTRIES } from "@/lib/world";
import { registerAdvertiser, addAdvertiserProfile } from "../actions";
import { getProfile, myAdvertiser } from "@/lib/session";
import { redirect } from "next/navigation";
import Submit from "@/components/Pending";
import Flash from "@/components/Flash";
export const metadata = { title: "Advertise on Kivora: create an advertiser account", description: "Open an advertiser account. No job posting or recruiter registration needed." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams; const p = await getProfile(); if (p && (await myAdvertiser(p.id))) redirect("/advertise/dashboard");
  const biz = (<section className="card space-y-3 p-5"><h2 className="text-xl">About your business or brand</h2>
    <div><label className="label">Advertising as</label><select name="kind" className="input"><option value="business">A business or organisation</option><option value="individual">An individual</option></select></div>
    <div><label className="label">What best describes you? *</label><select name="category" required defaultValue="" className="input"><option value="" disabled>Choose one</option>{ADV_CATEGORIES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
    <div><label className="label">Business or brand name *</label><input name="business_name" required maxLength={100} className="input" /></div>
    {!p && <div><label className="label">Contact person *</label><input name="contact_name" required maxLength={80} className="input" autoComplete="name" /></div>}
    {p && <input type="hidden" name="contact_name" value={p.full_name || p.email || "Advertiser"} />}
    <div><label className="label">Country *</label><select name="country" required className="input" defaultValue=""><option value="">Choose country</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
    <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">City</label><input name="city" maxLength={60} className="input" /></div><div><label className="label">Website</label><input name="website" type="url" maxLength={200} placeholder="https://" className="input" /></div></div>
    <div><label className="label">Billing address (for invoices)</label><input name="address" maxLength={200} className="input" /></div>
    <div><label className="label">Tax / GST number (optional)</label><input name="tax_id" maxLength={30} className="input" /></div></section>);
  const agree = <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" required className="mt-1 h-4 w-4" /><span>I agree to the <Link className="underline" href="/terms">terms</Link>, <Link className="underline" href="/privacy">privacy policy</Link> and <Link className="underline" href="/advertising-policy">advertising policy</Link>.</span></label>;
  return (<div className="wrap max-w-xl py-12"><h1 className="text-3xl">Create an advertiser account</h1><p className="mt-2 text-muted">For anyone who wants to promote something on Kivora. You do not need to be an employer or recruiter and you never need to post a job.</p><div className="mt-3"><Flash err={sp.e} /></div>
    {p ? (<form action={addAdvertiserProfile} className="mt-4 space-y-4"><p className="notice notice-info">You are signed in as {p.email}. An advertiser profile will be added to this account. Your other access does not change.</p>{biz}{agree}<Submit className="btn btn-primary w-full">Create advertiser profile</Submit></form>)
    : (<form action={registerAdvertiser} className="mt-4 space-y-4"><section className="card space-y-3 p-5"><h2 className="text-xl">Your login</h2><div><label className="label">Email *</label><input name="email" type="email" required className="input" autoComplete="email" /></div><div><label className="label">Phone with country code *</label><input name="phone" required inputMode="tel" className="input" placeholder="+44 7700 900123" /></div><div><label className="label">Password (8+ characters) *</label><input name="password" type="password" required minLength={8} className="input" autoComplete="new-password" /></div></section>{biz}{agree}<Submit className="btn btn-primary w-full" pending="Creating account...">Create advertiser account</Submit><p className="text-center text-sm">Already have a Kivora account? <Link href="/login?next=/advertise/register" className="font-extrabold text-brand-dark">Sign in</Link></p></form>)}</div>);
}
