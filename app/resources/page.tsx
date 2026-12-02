import Link from "next/link";
import { ARTICLES } from "@/lib/articles";
export const metadata = { title: "Career and hiring advice", description: "Practical guides on writing a CV, interviews, salary, spotting job scams, and hiring well.", alternates: { canonical: "/resources" } };
export default function Page() {
  const g = (a: "candidates" | "employers") => ARTICLES.filter((x) => x.audience === a);
  return (<div className="wrap py-10"><h1 className="text-4xl">Career and hiring advice</h1><p className="mt-2 max-w-2xl text-muted">Plain guides written for job seekers and small employers. No hype, no paid placements.</p>
    {(["candidates", "employers"] as const).map((k) => <section key={k} className="mt-8"><h2 className="text-2xl">{k === "candidates" ? "For job seekers" : "For employers"}</h2><div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{g(k).map((a) => <Link key={a.slug} href={`/resources/${a.slug}`} className="card block p-5 transition hover:-translate-y-0.5 hover:shadow-lg"><h3 className="text-lg">{a.title}</h3><p className="mt-2 text-sm text-muted">{a.description}</p></Link>)}</div></section>)}</div>);
}
