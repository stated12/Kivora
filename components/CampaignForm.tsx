import { COUNTRIES, TIMEZONES } from "@/lib/world";
import { OBJECTIVES } from "@/lib/ads";
import { saveCampaign } from "@/app/advertise/actions";
import Submit from "@/components/Pending";
import ImageInput from "@/components/ImageInput";
import { rupees } from "@/lib/format";
const CTAS = ["Learn more", "Apply now", "Visit site", "See jobs", "Contact us", "Get started"];
export default function CampaignForm({ c, placements, cats, lsCats = [] }: { c?: any; placements: any[]; cats: { slug: string; name: string }[]; lsCats?: { slug: string; name: string }[] }) {
  const t = c?.targeting || {}; const today = new Date().toISOString().slice(0, 10);
  return (<form action={saveCampaign} encType="multipart/form-data" className="mt-4 space-y-4">{c && <input type="hidden" name="id" value={c.id} />}
    <section className="card space-y-3 p-5"><h2 className="text-xl">Campaign</h2>
      <div><label className="label">Campaign name * <span className="font-normal text-muted">(only you see this)</span></label><input name="name" required minLength={3} maxLength={80} defaultValue={c?.name} className="input" /></div>
      <div><label className="label">Goal</label><select name="objective" defaultValue={c?.objective || "awareness"} className="input">{OBJECTIVES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div><label className="label">Notes for reviewers (optional)</label><textarea name="description" maxLength={300} rows={2} defaultValue={c?.description || ""} className="input" /></div></section>
    <section className="card space-y-3 p-5"><h2 className="text-xl">Your ad</h2>
      <div><label className="label">Headline * (5 to 60 characters)</label><input name="headline" required minLength={5} maxLength={60} defaultValue={c?.headline} className="input" /></div>
      <div><label className="label">Short text (optional, up to 120)</label><input name="body" maxLength={120} defaultValue={c?.body || ""} className="input" /></div>
      <div><label className="label">Button label *</label><select name="cta_label" defaultValue={c?.cta_label || "Learn more"} className="input">{CTAS.map((x) => <option key={x}>{x}</option>)}</select></div>
      <div><label className="label">Destination link * (https only)</label><input name="dest_url" type="url" required maxLength={500} defaultValue={c?.dest_url} placeholder="https://yourwebsite.com/page" className="input" /></div>
      <div><label className="label">Image * (JPG, PNG or WebP, large photos are shrunk automatically)</label><ImageInput />{c?.creative_path && <p className="mt-1 text-xs text-muted">An image is already saved. Upload a new one only to replace it.</p>}</div></section>
    <section className="card space-y-3 p-5"><h2 className="text-xl">Where and when</h2>
      <div><label className="label">Placement *</label><select name="placement_id" required defaultValue={c?.placement_id || ""} className="input"><option value="">Choose a placement</option>{placements.map((p) => <option key={p.id} value={p.id}>{p.name} - {rupees(p.price_per_day_paise)} per day ({p.min_days} to {p.max_days} days)</option>)}</select></div>
      <div className="grid gap-3 sm:grid-cols-3"><div><label className="label">Start date *</label><input name="start_date" type="date" required min={today} defaultValue={c?.start_date} className="input" /></div><div><label className="label">Days *</label><input name="days" type="number" required min={1} max={90} defaultValue={c?.days || 7} className="input" /></div>
        <div><label className="label">Time zone</label><select name="tz" defaultValue={c?.tz || "Asia/Kolkata"} className="input">{TIMEZONES.map((z) => <option key={z}>{z}</option>)}</select></div></div>
      <p className="text-xs text-muted">The campaign runs from the start of the start date to the end of the last day, in the time zone you choose. The price is a fixed daily rate: no bidding, no surprise charges.</p></section>
    <section className="card space-y-3 p-5"><h2 className="text-xl">Targeting (optional)</h2><p className="text-sm text-muted">Leave empty to show to everyone. Country is the country of the page the visitor is looking at (for example the country filter in job search). Nothing about individual people is used.</p>
      <div><label className="label">Countries</label><select name="countries" multiple size={6} defaultValue={t.countries || []} className="input">{COUNTRIES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
      <div><label className="label">Job categories</label><select name="categories" multiple size={6} defaultValue={t.categories || []} className="input">{cats.map((k) => <option key={k.slug} value={k.slug}>{k.name}</option>)}</select></div>
      <div><label className="label">Local Services categories</label><select name="categories" multiple size={6} defaultValue={t.categories || []} className="input">{lsCats.map((k) => <option key={k.slug} value={`ls:${k.slug}`}>{k.name}</option>)}</select><p className="mt-1 text-xs text-muted">For the Local Services placements. For example a tools brand can target only Electrician and Plumber pages.</p></div></section>
    <Submit className="btn btn-primary w-full" pending="Saving...">Save and see price</Submit></form>);
}
