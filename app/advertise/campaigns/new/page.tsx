import { requireAdvertiser } from "@/lib/session";
import { db } from "@/lib/db";
import AdvNav from "@/components/AdvNav";
import CampaignForm from "@/components/CampaignForm";
import Flash from "@/components/Flash";
export const metadata = { title: "New campaign", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; await requireAdvertiser("/advertise/campaigns/new");
  const [{ data: pl }, { data: cats }] = await Promise.all([db().from("ad_placements").select("*").eq("enabled", true).order("sort"), db().from("categories").select("slug,name").order("name")]); const { data: lsc } = await db().from("ls_categories").select("slug,name").eq("enabled", true).order("sort");
  return (<div className="wrap max-w-2xl py-8"><AdvNav /><h1 className="mt-4 text-3xl">New campaign</h1><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>{pl?.length ? <CampaignForm placements={pl} cats={cats || []} lsCats={lsc || []} /> : <p className="notice notice-info mt-4">No placements are open right now. Please check back soon.</p>}</div>);
}
