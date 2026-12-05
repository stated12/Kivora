import Link from "next/link";
import { countryName } from "@/lib/world";
import { icon, stars, portfolioUrl } from "@/lib/local";
export default function ProviderCard({ p, catName }: { p: any; catName?: string }) {
  return (<Link href={`/local/p/${p.slug}`} className="card block p-4 transition hover:-translate-y-0.5 hover:shadow-lg"><div className="flex items-start gap-3">{p.photo_path ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={portfolioUrl(p.photo_path) || ""} alt="" className="h-12 w-12 shrink-0 rounded-2xl object-cover" /> : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-soft text-2xl" aria-hidden>{icon(p.category_slug)}</span>}
    <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 font-display text-lg font-bold leading-tight">{p.display_name}{p.badge === "checked" && <span className="chip chip-ok" title="A Kivora admin checked this person's phone number. Optional and free.">✓ Checked</span>}</p>
      <p className="text-xs font-bold text-muted">{catName || p.category_slug.replace(/-/g, " ")} · {p.city}{p.state ? `, ${p.state}` : ""}{p.country !== "IN" ? `, ${countryName(p.country)}` : ""}</p></div></div>
    <p className="mt-2 text-sm">{p.headline}</p>
    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold text-muted">{Number(p.rating_n) > 0 ? <span className="text-brand-dark">{stars(Number(p.rating_avg))} {Number(p.rating_avg).toFixed(1)} ({Number(p.rating_n)})</span> : <span>New on Kivora</span>}{Number(p.completed_n) > 0 && <span>{Number(p.completed_n)} job{Number(p.completed_n) === 1 ? "" : "s"} done</span>}{p.years_exp != null && <span>{p.years_exp} yr experience</span>}</p></Link>);
}
