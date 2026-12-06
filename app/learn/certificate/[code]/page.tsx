import fs from "fs";
import path from "path";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Great_Vibes } from "next/font/google";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dayFmt } from "@/lib/format";
import { SITE_URL } from "@/lib/env";
import { setCertName } from "../../actions";
import PrintButton from "@/components/PrintButton";
import Flash from "@/components/Flash";
export const metadata = { title: "Certificate", robots: { index: false } };
export const dynamic = "force-dynamic";
const script = Great_Vibes({ subsets: ["latin"], weight: "400", display: "swap" });
const has = (f: string) => { try { return fs.existsSync(path.join(process.cwd(), "public/images/learn", f)); } catch { return false; } };
const SIGNERS = [["sign-avdhesh.png", "Avdhesh Kumbhar", "Founder"], ["sign-neha.png", "Neha Kumbhar", "Director"]] as const;
function Sign({ f, n, t }: { f: string; n: string; t: string }) {
  return (<div className="text-center"><div className="flex h-14 items-end justify-center sm:h-20">{has(f) ? <Image src={`/images/learn/${f}`} alt={`Signature of ${n}`} width={300} height={120} className="max-h-full w-auto object-contain" /> : <span className={`${script.className} text-3xl leading-none text-navy sm:text-5xl`}>{n}</span>}</div><div className="mt-1 border-t-2 border-navy pt-1 text-xs sm:text-sm"><b>{n}</b><br />{t}, Kivora</div></div>);
}
/** Printable certificate. Only the holder (or an administrator) can open it. Real signature images appear when uploaded to public/images/learn; until then the names are shown in a signature style. */
export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { code } = await params; const sp = await searchParams; const me = await requireUser(`/learn/certificate/${code}`);
  const { data: c } = await db().from("le_credentials").select("*").eq("code", code.toUpperCase().slice(0, 20)).maybeSingle();
  if (!c || (c.user_id !== me.id && !me.isAdmin) || c.status === "revoked") notFound();
  const unnamed = !c.learner_name || /^learner$/i.test(c.learner_name) || c.learner_name.includes("@");
  return (<div className="mx-auto max-w-4xl px-3 py-5">
    <div className="no-print"><Flash err={sp.e} ok={sp.ok} />
      <form action={setCertName} className={`card my-3 grid gap-2 p-3 sm:grid-cols-[1fr_auto] ${unnamed ? "border-brand" : ""}`}><input type="hidden" name="code" value={c.code} /><div><label className="label">{unnamed ? "Enter your full name for the certificate *" : "Name on the certificate"}</label><input name="name" required minLength={2} maxLength={80} defaultValue={unnamed ? "" : c.learner_name} className="input" autoComplete="name" /></div><button className="btn btn-dark self-end">Save name</button></form>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted">Tap Print, then choose Save as PDF.</p><PrintButton /></div></div>
    <div className="cert mx-auto bg-white p-2 sm:p-3"><div className="border-[6px] border-double border-navy px-4 py-6 text-center sm:px-10 sm:py-10">
      <Image src="/brand/kivora-logo.png" alt="Kivora" width={1678} height={522} className="mx-auto h-10 w-auto sm:h-14" /><p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.3em] text-brand-dark sm:text-xs">Kivora Learn &amp; Earn</p>
      <h1 className="mt-5 font-display text-3xl leading-tight text-navy sm:text-5xl">Certificate of Completion</h1>
      <p className="mt-5 text-sm text-muted sm:text-base">This is to certify that</p>
      <p className="mx-auto mt-2 inline-block border-b-2 border-brand px-4 pb-1 font-display text-2xl font-extrabold text-ink sm:text-4xl">{unnamed ? "Your name here" : c.learner_name}</p>
      <p className="mt-5 text-sm text-muted sm:text-base">has successfully completed the course</p>
      <p className="mt-1 font-display text-xl font-extrabold text-navy sm:text-3xl">{c.title}</p>
      <p className="mx-auto mt-3 max-w-xl text-xs text-muted sm:text-sm">{c.basis || "All lessons completed and the final quiz passed."}</p>
      <p className="mt-5 text-sm font-bold">Issued on {dayFmt(c.issued_on)}</p>
      <div className="mt-8 grid grid-cols-2 gap-6 sm:gap-16">{SIGNERS.map(([f, n, t]) => <Sign key={n} f={f} n={n} t={t} />)}</div>
      <div className="mt-6 text-[10px] text-muted sm:text-xs"><p>Certificate ID: <b className="text-ink">{c.code}</b></p><p className="break-all">Verify: {SITE_URL.replace(/^https?:\/\//, "")}/learn/verify/{c.code}</p><p className="mx-auto mt-2 max-w-xl">Issued by Kivora Learn. This is not a government or university qualification or a licence to practise. The verification page shows the record only if the holder has made it public.</p></div></div></div>
    <style>{`@media print{header,footer,.no-print{display:none!important}body{background:#fff}.cert{max-width:none!important;width:100%!important;padding:0!important}@page{size:A4 landscape;margin:8mm}}`}</style></div>);
}
