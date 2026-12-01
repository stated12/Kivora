import { requireUser, myCandidate } from "@/lib/session";
import { saveCandidate, withdrawConsentLocation } from "../actions";
import GpsButton from "@/components/GpsButton";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
import { AVAILABILITY, EMP_TYPES, WORK_MODES, PERIODS } from "@/lib/format";
import { signedUrl } from "@/lib/upload";
export const metadata = { title: "My profile" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; welcome?: string; need?: string; next?: string }> }) {
  const sp = await searchParams; const p = await requireUser("/candidate/profile"); const c: any = (await myCandidate(p.id)) || {};
  const cv = c.cv_path ? await signedUrl(c.cv_path) : null; const L = (a: any[] | null) => (a || []).join("\n");
  return (<div className="wrap max-w-3xl py-8"><h1 className="text-3xl">Your candidate profile</h1><p className="mt-1 text-muted">Free, always. Employers see this when you apply. You choose what is shared. There is no resume builder here: add your details, or upload the CV you already have.</p>
    <div className="mt-4 space-y-2">{sp.welcome && <p className="notice notice-ok">Welcome to Kivora. Complete your profile so employers can judge your match.</p>}{sp.need && <p className="notice notice-info">Add your city and skills first, then you can apply.</p>}<Flash err={sp.e} ok={sp.ok} /></div>
    <form action={saveCandidate} className="mt-5 space-y-5"><input type="hidden" name="next" value={sp.next || ""} />
      <section className="card space-y-3 p-5"><h2 className="text-xl">About you</h2>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Full name *</label><input name="full_name" defaultValue={p.full_name || ""} required className="input" /></div><div><label className="label">Mobile number</label><input name="phone" defaultValue={p.phone || ""} className="input" inputMode="tel" /></div></div>
        <div><label className="label">Headline (for example: Sales executive, 3 years)</label><input name="headline" defaultValue={c.headline || ""} maxLength={100} className="input" /></div>
        <div><label className="label">Short summary</label><textarea name="summary" defaultValue={c.summary || ""} maxLength={1200} className="input" /></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Total experience (years)</label><input name="experience_years" type="number" step="0.5" min="0" max="60" defaultValue={c.experience_years ?? ""} className="input" /></div><div><label className="label">Languages (comma separated)</label><input name="languages" defaultValue={(c.languages || []).join(", ")} className="input" /></div></div></section>
      <section className="card space-y-3 p-5"><h2 className="text-xl">Skills and background</h2>
        <div><label className="label">Skills (comma separated) *</label><input name="skills" defaultValue={(c.skills || []).join(", ")} className="input" placeholder="Sales, Tally, Hindi, Two-wheeler licence" /></div>
        <div><label className="label">Education (one per line)</label><textarea name="education" defaultValue={L(c.education)} className="input" placeholder="B.Com, Gujarat University, 2021" /></div>
        <div><label className="label">Work experience (one per line)</label><textarea name="experience" defaultValue={L(c.experience)} className="input" placeholder="Sales executive, ABC Traders, 2022 to 2024" /></div>
        <div><label className="label">Certifications and licences (one per line). These are self-declared until verified.</label><textarea name="certifications" defaultValue={L(c.certifications)} className="input" /></div>
        <div><label className="label">Existing CV (optional, PDF or image, max 3 MB, kept private)</label><input name="cv" type="file" accept="application/pdf,image/*" className="input" />{cv && <p className="mt-1 text-xs">A CV is saved. <a className="underline" href={cv} target="_blank" rel="noopener noreferrer">Open (link valid 10 minutes)</a></p>}</div></section>
      <section className="card space-y-3 p-5"><h2 className="text-xl">Where you can work</h2>
        <div className="grid gap-3 sm:grid-cols-3"><div><label className="label">Current city *</label><input name="current_city" defaultValue={c.current_city || "Ahmedabad"} required className="input" /></div><div><label className="label">Locality</label><input name="current_locality" defaultValue={c.current_locality || ""} className="input" /></div><div><label className="label">PIN code</label><input name="postal_code" defaultValue={c.postal_code || ""} className="input" inputMode="numeric" /></div></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Map pin: latitude</label><input name="lat" defaultValue={c.lat ?? ""} className="input" inputMode="decimal" /></div><div><label className="label">Map pin: longitude</label><input name="lng" defaultValue={c.lng ?? ""} className="input" inputMode="decimal" /></div></div>
        <GpsButton /><p className="text-xs text-muted">Optional. Used once to estimate distance to jobs. We never track you. You can remove it any time.</p>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Longest commute you accept (km)</label><input name="max_commute_km" type="number" min="1" max="200" defaultValue={c.max_commute_km ?? ""} className="input" /></div><div><label className="label">Preferred localities (comma separated)</label><input name="preferred_localities" defaultValue={(c.preferred_localities || []).join(", ")} className="input" /></div></div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="relocation" defaultChecked={!!c.relocation} className="h-4 w-4" /> I am willing to relocate</label></section>
      <section className="card space-y-3 p-5"><h2 className="text-xl">What you are looking for</h2>
        <div><p className="label">Work mode</p><div className="flex flex-wrap gap-3">{WORK_MODES.map(([v, l]) => <label key={v} className="flex items-center gap-1.5 text-sm font-semibold"><input type="checkbox" name="work_modes" value={v} defaultChecked={(c.work_modes || []).includes(v)} className="h-4 w-4" />{l}</label>)}</div></div>
        <div><p className="label">Job type</p><div className="flex flex-wrap gap-3">{EMP_TYPES.map(([v, l]) => <label key={v} className="flex items-center gap-1.5 text-sm font-semibold"><input type="checkbox" name="employment_types" value={v} defaultChecked={(c.employment_types || []).includes(v)} className="h-4 w-4" />{l}</label>)}</div></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Expected pay (₹)</label><input name="expected_salary" type="number" min="0" step="1" defaultValue={c.expected_salary_paise ? c.expected_salary_paise / 100 : ""} className="input" /></div><div><label className="label">Pay period</label><select name="salary_period" defaultValue={c.salary_period || "month"} className="input">{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Availability</label><select name="availability" defaultValue={c.availability || "open"} className="input">{AVAILABILITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div><div><label className="label">Available from (if chosen)</label><input name="available_from" type="date" defaultValue={c.available_from || ""} className="input" /></div></div>
        <p className="text-xs text-muted">Saving confirms your availability today, so employers know it is current.</p></section>
      <section className="card space-y-2 p-5"><h2 className="text-xl">Privacy</h2>
        <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" name="visible" defaultChecked={c.visible !== false} className="mt-0.5 h-4 w-4" /> Let employers who receive my application see my profile</label>
        <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" name="share_contact" defaultChecked={!!c.share_contact} className="mt-0.5 h-4 w-4" /> Show my phone number to employers I apply to</label></section>
      <Submit className="btn btn-primary w-full sm:w-auto" pending="Saving...">Save profile</Submit></form>
    {c.lat != null && <form action={withdrawConsentLocation} className="mt-4"><button className="btn btn-line btn-sm">Remove my saved map pin</button></form>}</div>);
}
