import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getProfile } from "@/lib/session";
import { catLabel, isLive } from "@/lib/press";
import { dayFmt } from "@/lib/format";
import { countryName } from "@/lib/world";
import { SITE_URL } from "@/lib/env";
import ShareBar from "@/components/ShareBar";
import PressBeacon from "@/components/PressBeacon";
export const dynamic = "force-dynamic";
const load = async (slug: string) => (await db().from("press_releases").select("*").eq("slug", slug).maybeSingle()).data;
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const r: any = await load(slug); if (!r || r.status !== "approved") return { title: "Press release", robots: { index: false } }; const url = `/press/${r.slug}`; return { title: r.title, description: r.summary, alternates: { canonical: url }, robots: { index: isLive(r) }, openGraph: { type: "article", title: r.title, description: r.summary, url, publishedTime: r.published_at, siteName: "Kivora" }, twitter: { card: "summary", title: r.title, description: r.summary } }; }
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const r: any = await load(slug); const me = await getProfile().catch(() => null); const priv = !!me && (me.isAdmin || me.id === r?.user_id); if (!r || (r.status !== "approved" && !priv)) notFound();
  const live = isLive(r); const url = `${SITE_URL}/press/${r.slug}`; const paras = String(r.body).split(/\n{2,}/).map((s: string) => s.trim()).filter(Boolean);
  const ld = { "@context": "https://schema.org", "@type": "NewsArticle", headline: r.title, description: r.summary, datePublished: r.published_at, author: { "@type": "Organization", name: r.org_name }, publisher: { "@type": "Organization", name: "Kivora", logo: { "@type": "ImageObject", url: SITE_URL + "/brand/kivora-logo.png" } }, mainEntityOfPage: url };
  return (<article className="wrap max-w-3xl py-8">{r.status === "approved" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
    {live && <PressBeacon id={r.id} />}<p className="text-sm"><Link href="/press" className="underline">Newsroom</Link></p>
    {r.status !== "approved" && <p className="notice notice-info mt-3">Preview. This release is {r.status === "pending" ? "in review" : r.status}. Only you and administrators can see it.</p>}
    {r.status === "approved" && !live && <p className="notice notice-info mt-3">This release is archived and no longer listed in the newsroom.</p>}
    <p className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold text-muted"><span className="chip">{catLabel(r.category)}</span>{r.org_name}{r.city ? ` · ${r.city}` : ""}{r.country ? `, ${countryName(r.country)}` : ""} · {dayFmt(r.published_at || r.created_at)}</p>
    <h1 className="mt-2 text-3xl md:text-4xl">{r.title}</h1><p className="mt-3 text-lg font-semibold text-muted">{r.summary}</p>
    <div className="mt-4"><ShareBar url={url} title={r.title} /></div>
    {(r.images || []).length > 0 && <div className={`mt-5 grid gap-2 ${(r.images || []).length > 1 ? "sm:grid-cols-2" : ""}`}>{(r.images as string[]).map((im, i) => <img key={im} src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/kv-press/${im}`} alt={`${r.title} (image ${i + 1})`} loading="lazy" className="w-full rounded-xl border border-line object-cover" />)}</div>}<div className="prose-page mt-5">{paras.map((p: string, i: number) => <p key={i} className="whitespace-pre-line">{p}</p>)}</div>
    <div className="card mt-6 p-4 text-sm"><p className="font-bold">About the publisher: {r.org_name}</p>{r.website && r.status === "approved" && <p className="mt-1"><a href={`/api/press/out?id=${r.id}`} target="_blank" rel="nofollow noopener noreferrer" className="font-bold text-brand-dark underline">Visit website</a></p>}<p className="mt-1">Media and editorial contact: <a href={`mailto:${r.contact_email}`} className="underline">{r.contact_email}</a></p></div>
    <p className="mt-4 text-xs text-muted">This is a press release written and submitted by {r.org_name}. Kivora checks releases against its editorial rules but does not verify or endorse the claims in them. <Link href="/press/pricing#rules" className="underline">Editorial rules</Link></p></article>);
}
