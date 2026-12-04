import Link from "next/link";
import { FREE_POINTS } from "@/lib/local";
export const metadata = { title: "Why Kivora Local Services is free", description: "Local Services is free for customers and independent professionals. Here is how Kivora pays for it, and what we promise never to charge." };
export default function Page() {
  return (<div className="wrap max-w-3xl py-10"><p className="kicker">Our promise</p><h1 className="mt-1 text-4xl">Local Services is free. Forever.</h1><p className="mt-3 text-lg text-muted">Customers and independent professionals use the whole core platform without paying anything.</p>
    <ul className="mt-5 grid gap-2 sm:grid-cols-2">{FREE_POINTS.map((f) => <li key={f} className="card p-3 font-bold text-ok">✓ {f}</li>)}</ul>
    <div className="prose-page mt-6"><h2>How does Kivora pay for this?</h2><p>Kivora Local Services is built to grow a large, trusted network of customers and professionals. We earn from <Link href="/advertise">Kivora Promote</Link>, where relevant businesses such as tools and hardware brands, building suppliers, electrical and plumbing brands, insurers, training institutes and property companies pay to show clearly labelled advertisements.</p>
      <h2>What advertising can and cannot do</h2><ul><li>Every advertisement is labelled &quot;Sponsored&quot; and shows who paid.</li><li>Nobody can buy a higher position in the list of professionals. Order is by rating and experience.</li><li>An advertisement is never presented as a recommended or verified provider.</li><li>Advertisers do not get your phone number or request details.</li></ul>
      <h2>What the optional &quot;Checked&quot; badge means</h2><p>A Kivora administrator may check a professional&apos;s phone number by hand. It is free, optional, and not a guarantee of skill, licence or quality. Always agree the price and scope before work begins.</p>
      <h2>What Kivora is not</h2><p>Kivora connects people. It does not employ professionals, set prices, hold money or guarantee work. Read our <Link href="/safety">safety tips</Link>.</p></div>
    <div className="mt-6 flex flex-wrap gap-2"><Link href="/local" className="btn btn-primary">Find a professional</Link><Link href="/local/join" className="btn btn-line">List yourself free</Link></div></div>);
}
