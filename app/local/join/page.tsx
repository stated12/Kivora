import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { lsCategories, FREE_POINTS } from "@/lib/local";
import ProviderForm from "@/components/ProviderForm";
import Flash from "@/components/Flash";
export const metadata = { title: "List your service free", description: "Create a free Kivora Local Services profile. No fees, no plans, no commission." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams; const p = await requireUser("/local/join"); const { data: ex } = await db().from("ls_providers").select("id").eq("user_id", p.id).maybeSingle(); if (ex) redirect("/local/dashboard"); const cats = await lsCategories();
  return (<div className="wrap max-w-2xl py-10"><p className="kicker">Kivora Local Services</p><h1 className="mt-1 text-3xl">List your service, free</h1><p className="mt-2 text-muted">Customers near you will find your profile and send requests. You keep everything you earn.</p><p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold text-ok">{FREE_POINTS.slice(0, 5).map((f) => <span key={f}>✓ {f}</span>)}</p><div className="mt-3"><Flash err={sp.e} /></div><div className="mt-3"><ProviderForm cats={cats} phone={p.phone} /></div></div>);
}
