import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { myProvider, PROVIDER_KINDS } from "@/lib/learn";
import { applyProvider } from "../actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "Training providers", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const me = await requireUser("/learn/provider"); const p = await myProvider(me.id);
  const { data: cs } = p ? await db().from("le_courses").select("id,title,status").eq("provider_id", p.id).order("created_at", { ascending: false }) : { data: [] };
  return (<div className="wrap max-w-2xl py-8"><h1 className="text-3xl">Training providers</h1><p className="mt-1 text-muted">Universities, colleges, institutes, trainers, NGOs and companies can publish free courses with lessons and a quiz. Kivora reviews every provider and course before it is public.</p><div className="mt-2"><Flash err={sp.e} ok={sp.ok} /></div>
    {!p ? <form action={applyProvider} className="card mt-4 space-y-3 p-4"><h2 className="text-xl">Apply as a provider</h2><div><label className="label">Organisation or trainer name *</label><input name="name" required maxLength={100} className="input" /></div><div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Type</label><select name="kind" className="input">{PROVIDER_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div><div><label className="label">City</label><input name="city" className="input" /></div></div><div><label className="label">Website (https://)</label><input name="website" className="input" /></div><div><label className="label">About</label><textarea name="description" rows={3} maxLength={800} className="input" /></div><Submit className="btn btn-primary w-full">Apply</Submit></form>
      : <div className="card mt-4 p-4 text-sm"><p className="font-extrabold">{p.name} · <span className="chip">{p.status}</span></p>{p.review_note && <p className="mt-1">{p.review_note}</p>}{p.status === "approved" && <p className="mt-2"><Link href="/learn/provider/new" className="btn btn-primary btn-sm">New course</Link></p>}
        <ul className="mt-3 space-y-1">{(cs || []).map((c: any) => <li key={c.id}><Link className="underline" href={`/learn/provider/${c.id}`}>{c.title}</Link> · {c.status}</li>)}</ul></div>}</div>);
}
