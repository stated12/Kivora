import AdSlot from "./AdSlot";
import { serveAds, adImageUrl } from "@/lib/ads";
/** Server wrapper: asks the database for eligible campaigns and renders a clearly labelled Sponsored card. Renders nothing when there are none. */
export default async function Sponsored({ placement, country, category }: { placement: string; country?: string | null; category?: string | null }) {
  const ads = await serveAds(placement, country, category, 1); if (!ads.length) return null; const a = ads[0];
  return <div className="my-4"><AdSlot id={a.id} token={a.token} img={adImageUrl(a.creative_path)} headline={a.headline} body={a.body} cta={a.cta_label} advertiser={a.advertiser} /></div>;
}
