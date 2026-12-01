import Link from "next/link";
import Logo from "./Logo";
export default function Footer() {
  const cols: [string, [string, string][]][] = [["Candidates", [["/jobs", "Find jobs"], ["/register?type=candidate", "Create profile"], ["/safety", "Stay safe"]]], ["Employers", [["/hire", "Hire with Kivora"], ["/register?type=employer", "Post a job"], ["/pricing", "Pricing"]]], ["Agencies", [["/agencies", "For agencies"], ["/register?type=agency", "Register agency"]]], ["Company", [["/safety", "Safety and trust"], ["/privacy", "Privacy"], ["/terms", "Terms"]]]];
  return (<footer className="mt-16 bg-navy text-white"><div className="wrap grid gap-8 py-12 md:grid-cols-5"><div className="md:col-span-1"><div className="inline-block rounded-xl bg-white p-2"><Logo className="h-8 w-auto" /></div><p className="mt-3 text-sm text-white/70">Right Work. Right People. Real Outcomes.</p></div>
    {cols.map(([h, ls]) => <div key={h}><p className="text-xs font-extrabold uppercase tracking-widest text-amber">{h}</p><ul className="mt-3 space-y-2 text-sm">{ls.map(([u, l]) => <li key={l}><Link href={u} className="text-white/80 hover:text-white">{l}</Link></li>)}</ul></div>)}</div>
    <div className="border-t border-white/10 py-4 text-center text-xs text-white/60">Kivora is recruitment software and a marketplace. It is not a staffing agency and does not guarantee jobs, interviews or hiring. Candidates never pay to apply.</div></footer>);
}
