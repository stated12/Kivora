import Link from "next/link";
import { requireOrg } from "@/lib/session";
import { listCategories } from "@/lib/jobs";
import JobForm from "@/components/JobForm";
import Flash from "@/components/Flash";
export const metadata = { title: "Post a job" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ cat?: string; e?: string }> }) {
  const sp = await searchParams; const { org } = await requireOrg("/org/jobs/new"); const cats = await listCategories(); const cat = cats.find((c: any) => c.slug === sp.cat);
  return (<div className="wrap max-w-3xl py-8"><Link href="/org" className="text-sm font-bold underline">← Dashboard</Link><h1 className="mt-2 text-3xl">Post a job</h1>
    {!cat ? (<><p className="mt-1 text-muted">Step 1: pick the category. It decides which role-specific questions you see.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{cats.map((c: any) => <Link key={c.slug} href={`/org/jobs/new?cat=${c.slug}`} className="card block p-4 font-bold hover:border-brand">{c.name}{c.regulated && <span className="chip chip-warn ml-2">Regulated</span>}</Link>)}</div></>)
      : (<><div className="mt-2"><Flash err={sp.e} /></div><p className="mt-1 text-muted">Step 2: the details. <Link className="underline" href="/org/jobs/new">Change category</Link></p><div className="mt-4"><JobForm org={org} cat={cat} /></div></>)}</div>);
}
