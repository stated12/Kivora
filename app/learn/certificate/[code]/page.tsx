import fs from "fs";
import path from "path";
import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dayFmt } from "@/lib/format";
import { SITE_URL } from "@/lib/env";
import PrintButton from "@/components/PrintButton";
export const metadata = { title: "Certificate", robots: { index: false } };
export const dynamic = "force-dynamic";
const has = (f: string) => { try { return fs.existsSync(path.join(process.cwd(), "public/images/learn", f)); } catch { return false; } };
/** Printable certificate. Only the holder (or an administrator) can open it. Signature images appear when the files are uploaded to public/images/learn. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params; const me = await requireUser(`/learn/certificate/${code}`);
  const { data: c } = await db().from("le_credentials").select("*").eq("code", code.toUpperCase().slice(0, 20)).maybeSingle();
  if (!c || (c.user_id !== me.id && !me.isAdmin) || c.status === "revoked") notFound();
  const sig = [["sign-avdhesh.png", "Avdhesh Kumbhar", "Founder"], ["sign-neha.png", "Neha Kumbhar", "Director"]] as const;
  return (<div className="mx-auto max-w-5xl px-3 py-6"><div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted">Tap Print, then choose Save as PDF.</p><PrintButton /></div>
    <div className="cert relative mx-auto bg-white p-3" style={{ aspectRatio: "1.414 / 1", maxWidth: "1000px" }}>
      <div className="flex h-full flex-col items-center justify-between border-[6px] border-double border-navy p-5 text-center sm:p-8">
        <div><Image src="/brand/kivora-logo.png" alt="Kivora" width={1678} height={522} className="mx-auto h-10 w-auto sm:h-14" /><p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.3em] text-brand-dark sm:text-xs">Kivora Learn &amp; Earn</p></div>
        <div><h1 className="font-display text-2xl text-navy sm:text-5xl">Certificate of Completion</h1><p className="mt-3 text-xs text-muted sm:text-base">This is to certify that</p><p className="mt-2 border-b-2 border-brand px-6 pb-1 font-display text-2xl font-extrabold text-ink sm:text-4xl">{c.learner_name}</p><p className="mt-3 text-xs text-muted sm:text-base">has successfully completed the course</p><p className="mt-1 text-lg font-extrabold text-navy sm:text-3xl">{c.title}</p><p className="mx-auto mt-2 max-w-xl text-[10px] text-muted sm:text-sm">{c.basis || "All lessons completed and the final quiz passed."}</p></div>
        <div className="grid w-full grid-cols-3 items-end gap-2 text-[10px] sm:text-sm">
          {sig.slice(0, 1).map(([f, n, t]) => <div key={n}>{has(f) ? <Image src={`/images/learn/${f}`} alt={`Signature of ${n}`} width={300} height={120} className="mx-auto h-10 w-auto object-contain sm:h-16" /> : <div className="h-10 sm:h-16" />}<div className="border-t border-ink pt-1"><b>{n}</b><br />{t}, Kivora</div></div>)}
          <div><p className="font-bold">Issued {dayFmt(c.issued_on)}</p><p className="mt-1 text-muted">ID {c.code}</p><p className="break-all text-muted">Verify: {SITE_URL.replace(/^https?:\/\//, "")}/learn/verify/{c.code}</p></div>
          {sig.slice(1).map(([f, n, t]) => <div key={n}>{has(f) ? <Image src={`/images/learn/${f}`} alt={`Signature of ${n}`} width={300} height={120} className="mx-auto h-10 w-auto object-contain sm:h-16" /> : <div className="h-10 sm:h-16" />}<div className="border-t border-ink pt-1"><b>{n}</b><br />{t}, Kivora</div></div>)}</div>
        <p className="text-[8px] text-muted sm:text-[10px]">Issued by Kivora Learn. This is not a government or university qualification or a licence to practise. Verify the record using the ID above. Verification shows the record only if the holder has made it public.</p></div></div>
    <style>{`@media print{header,footer,.no-print{display:none!important}body{background:#fff}.cert{max-width:none!important;width:100%!important}@page{size:A4 landscape;margin:8mm}}`}</style></div>);
}
