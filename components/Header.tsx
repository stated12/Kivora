import Link from "next/link";
import Logo from "./Logo";
import Bell from "./Bell";
import MenuClose from "./MenuClose";
import { getProfile, myOrgs, myAdvertiser } from "@/lib/session";
import { logout } from "@/app/actions";
export default async function Header() {
  const p = await getProfile(); const orgs = p ? await myOrgs(p.id).catch(() => []) : []; const isAdv = p ? !!(await myAdvertiser(p.id).catch(() => null)) : false;
  const nav: [string, string][] = [["/jobs", "Find jobs"], ["/learn", "Learn & Earn"], ["/local", "Local services"], ["/press", "Newsroom"], ["/hire", "For employers"], ["/agencies", "For agencies"], ["/pricing", "Pricing"], ["/safety", "Safety"]];
  return (<header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur">
    <MenuClose /><div className="wrap flex h-16 items-center gap-3"><Link href="/" aria-label="Kivora home" className="shrink-0"><Logo /></Link>
      <nav className="ml-6 hidden items-center gap-6 text-sm font-bold xl:flex">{nav.map(([h, l]) => <Link key={h} href={h} className="hover:text-brand-dark">{l}</Link>)}</nav>
      <div className="ml-auto flex shrink-0 items-center gap-1">{p && <Bell userId={p.id} />}
        {p ? (<details className="relative"><summary className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-navy text-sm font-extrabold text-white" aria-label="Account menu">{(p.full_name || p.email || "K").slice(0, 1).toUpperCase()}</summary>
          <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-white py-1 text-sm font-semibold shadow-2xl">
            {orgs.length > 0 ? <Link className="block px-4 py-2 hover:bg-soft" href="/org">Hiring dashboard</Link> : <Link className="block px-4 py-2 hover:bg-soft" href="/candidate">My dashboard</Link>}
            {orgs.length > 0 && <Link className="block px-4 py-2 hover:bg-soft" href="/candidate">My candidate profile</Link>}{orgs.length > 0 && <Link className="block px-4 py-2 hover:bg-soft" href="/org/talent">Find skilled talent</Link>}
            <Link className="block px-4 py-2 hover:bg-soft" href="/candidate/applications">My applications</Link><Link className="block px-4 py-2 hover:bg-soft" href="/learn/me">My learning</Link><Link className="block px-4 py-2 hover:bg-soft" href="/candidate/alerts">Job alerts</Link><Link className="block px-4 py-2 hover:bg-soft" href="/candidate/agencies">Agencies</Link><Link className="block px-4 py-2 hover:bg-soft" href="/local/requests">My service requests</Link><Link className="block px-4 py-2 hover:bg-soft" href="/local/dashboard">My service listing</Link><Link className="block px-4 py-2 hover:bg-soft" href="/press/mine">My press releases</Link><Link className="block px-4 py-2 hover:bg-soft" href="/candidate/saved">Saved jobs</Link>
            <Link className="block px-4 py-2 hover:bg-soft" href={isAdv ? "/advertise/dashboard" : "/advertise"}>{isAdv ? "Advertiser dashboard" : "Advertise with Kivora"}</Link>
            {p.isAdmin && <Link className="block px-4 py-2 hover:bg-soft" href="/admin">Admin</Link>}
            <form action={logout}><button className="block w-full px-4 py-2 text-left hover:bg-soft">Sign out</button></form></div></details>)
          : <><Link href="/login" className="btn btn-line btn-sm">Sign in</Link><Link href="/register" className="btn btn-primary btn-sm hidden sm:inline-flex">Join free</Link></>}</div></div>
    <nav className="wrap flex gap-5 overflow-x-auto pb-2 text-sm font-bold xl:hidden">{nav.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap">{l}</Link>)}</nav></header>);
}
