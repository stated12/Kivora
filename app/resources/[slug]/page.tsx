import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ARTICLES, getArticle } from "@/lib/articles";
import { SITE_URL } from "@/lib/env";
export const dynamicParams = false;
export function generateStaticParams() { return ARTICLES.map((a) => ({ slug: a.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> { const { slug } = await params; const a = getArticle(slug); return a ? { title: a.title, description: a.description, alternates: { canonical: `/resources/${a.slug}` }, openGraph: { title: a.title, description: a.description, type: "article" } } : {}; }
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const a = getArticle(slug); if (!a) notFound();
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.description, dateModified: a.updated, author: { "@type": "Organization", name: "Kivora" }, publisher: { "@type": "Organization", name: "Kivora" }, mainEntityOfPage: `${SITE_URL}/resources/${a.slug}` };
  const more = ARTICLES.filter((x) => x.slug !== a.slug && x.audience === a.audience).slice(0, 3);
  return (<article className="wrap prose-page max-w-3xl py-10"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    <nav aria-label="Breadcrumb" className="text-sm"><Link href="/resources" className="underline">Advice</Link> / {a.title}</nav><h1 className="mt-3 text-4xl">{a.title}</h1><p className="mt-2 text-sm text-muted">Updated {a.updated}</p>
    {a.sections.map((s) => <section key={s.h}><h2>{s.h}</h2>{s.p.map((t, i) => <p key={i}>{t}</p>)}</section>)}
    <div className="notice notice-info mt-8">{a.audience === "candidates" ? <>Ready to apply? <Link href="/jobs" className="underline">Find jobs</Link> or <Link href="/candidate/cv-check" className="underline">check your CV profile</Link>.</> : <>Ready to hire? <Link href="/register?type=employer" className="underline">Post a job</Link> or see <Link href="/pricing" className="underline">pricing</Link>.</>}</div>
    <h2>More guides</h2><ul>{more.map((m) => <li key={m.slug}><Link href={`/resources/${m.slug}`} className="underline">{m.title}</Link></li>)}</ul></article>);
}
