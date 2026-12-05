import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getProfile } from "@/lib/session";
import { requestSession } from "../../actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { id } = await params; const sp = await searchParams; if (!/^[0-9a-f-]{36}$/.test(id)) notFound(); const { data: m } = await db().from("le_mentors").select("*").eq("id", id).eq("status", "approved").maybeSingle(); if (!m) notFound(); const me = await getProfile().catch(() => null);
  return (<div className="wrap max-w-2xl py-8"><p className="text-sm"><Link href="/learn/mentors" className="underline">Mentors</Link></p><h1 className="mt-1 text-3xl">{m.name}</h1>{m.verified && <span className="chip chip-ok text-xs">Credentials checked by Kivora</span>}<p className="mt-2 text-lg font-semibold text-muted">{m.headline}</p>{m.background && <p className="mt-3 whitespace-pre-line">{m.background}</p>}<p className="mt-3 text-sm text-muted">{(m.topics || []).join(", ")} · {m.mode}{m.city ? ` · ${m.city}` : ""}{m.availability ? ` · ${m.availability}` : ""}</p><div className="mt-2"><Flash err={sp.e} ok={sp.ok} /></div>
    {me ? <form action={requestSession} className="card mt-4 space-y-3 p-4"><h2 className="text-xl">Request a free session</h2><input type="hidden" name="id" value={m.id} /><div><label className="label">What do you want to discuss? *</label><textarea name="topic" required minLength={5} maxLength={200} rows={3} className="input" /></div><div><label className="label">Preferred days or times</label><input name="preferred" className="input" /></div><Submit className="btn btn-primary w-full">Send request</Submit></form> : <p className="mt-4"><Link href={`/login?next=/learn/mentors/${id}`} className="btn btn-primary">Sign in to request a session</Link></p>}</div>);
}
