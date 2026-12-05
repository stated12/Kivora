import Link from "next/link";
import { COUNTRIES } from "@/lib/world";
import { register, createOrg } from "../actions";
import { getProfile } from "@/lib/session";
import Submit from "@/components/Pending";
export const metadata = { title: "Create your account" };
export const dynamic = "force-dynamic";
const TYPES: [string, string, string][] = [["candidate", "I am looking for work", "Free. Search, apply and track."], ["employer", "I am hiring for my business", "Direct employer account."], ["agency", "I am a recruiter or agency", "5 free posts for 15 days."], ["seeker", "I need a local service", "Free. Find an electrician, plumber, tutor and more near you."], ["provider", "I offer a local service", "Free. List yourself and get customers. No fees."]];
export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string; e?: string }> }) {
  const sp = await searchParams; const type = ["candidate", "employer", "agency", "seeker", "provider"].includes(sp.type || "") ? sp.type! : "candidate"; const p = await getProfile(); const org = type === "employer" || type === "agency";
  const orgFields = org && (<section className="card space-y-3 p-5"><h2 className="text-xl">{type === "agency" ? "Agency or recruiter details" : "Organisation details"}</h2>
    <div><label className="label">{type === "agency" ? "Agency / recruiter name" : "Company name"} *</label><input name="org_name" required maxLength={100} className="input" /></div>
    <div><label className="label">Country of registration *</label><select name="country" required className="input" defaultValue=""><option value="">Choose country</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
    <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">City *</label><input name="city" required maxLength={60} className="input" /></div><div><label className="label">State / region</label><input name="state" maxLength={60} className="input" /></div></div>
    <div><label className="label">Business registration number (company, tax or VAT number)</label><input name="reg_no" maxLength={40} className="input" /><p className="mt-1 text-xs text-muted">Used to verify your organisation and to stop one business claiming the free pass twice. You must be verified before a job goes live.</p></div>
    <div><label className="label">Office phone (optional)</label><input name="org_phone" maxLength={20} className="input" inputMode="tel" /></div></section>);
  return (<div className="wrap max-w-xl py-12"><h1 className="text-3xl">{p && org ? "Add an organisation" : "Create your Kivora account"}</h1>
    <div className="mt-4 grid gap-2">{TYPES.map(([t, a, b]) => <Link key={t} href={`/register?type=${t}`} className={`card block p-3 ${t === type ? "border-brand ring-2 ring-brand/30" : ""}`}><b>{a}</b><span className="block text-sm text-muted">{b}</span></Link>)}</div>
    {sp.e && <p role="alert" className="notice notice-bad mt-4">{sp.e}</p>}
    {type === "agency" && <p className="notice notice-info mt-4">Founding Recruiter Access Pass: every newly registered recruiter or agency gets 5 free job posts for 15 days, with all standard features. No card needed and nothing renews automatically. Verification is required before a job goes live.</p>}
    {p && org ? (<form action={createOrg} className="mt-4 space-y-4"><input type="hidden" name="type" value={type} />{orgFields}<Submit className="btn btn-primary w-full">Create organisation</Submit></form>) : p ? (<p className="card mt-4 p-4">You are signed in. {type === "seeker" ? <Link href="/local" className="font-bold text-brand-dark">Find a local service</Link> : type === "provider" ? <Link href="/local/join" className="font-bold text-brand-dark">List your service free</Link> : <Link href="/candidate/profile" className="font-bold text-brand-dark">Complete your candidate profile</Link>}.</p>) : (
    <form action={register} className="mt-4 space-y-4"><input type="hidden" name="type" value={type} />
      <section className="card space-y-3 p-5"><h2 className="text-xl">About you</h2><div><label className="label">Full name *</label><input name="name" required maxLength={80} className="input" autoComplete="name" /></div>
        <div><label className="label">Phone number with country code *</label><input name="phone" required className="input" inputMode="tel" autoComplete="tel" placeholder="+44 7700 900123" /></div>
        <div><label className="label">Your country</label><select name="country_home" className="input" defaultValue=""><option value="">Choose country</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
        <div><label className="label">Email *</label><input name="email" type="email" required className="input" autoComplete="email" /></div>
        <div><label className="label">Password (8+ characters) *</label><input name="password" type="password" required minLength={8} className="input" autoComplete="new-password" /></div></section>
      {orgFields}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" className="mt-1 h-4 w-4" required /> <span>I agree to the <Link className="underline" href="/terms">terms</Link> and <Link className="underline" href="/privacy">privacy policy</Link>.</span></label>
      <Submit className="btn btn-primary w-full" pending="Creating account...">Create account</Submit>
      <p className="text-center text-sm">Already registered? <Link href="/login" className="font-extrabold text-brand-dark">Sign in</Link></p></form>)}</div>);
}
