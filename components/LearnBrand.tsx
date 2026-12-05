import fs from "fs";
import path from "path";
import Image from "next/image";
/** Required association line for Learn & Earn. The photo appears only when the file has been uploaded to public/images/learn/kiran-bedi.jpg. */
export default function LearnBrand({ compact = false }: { compact?: boolean }) {
  let photo = false; try { photo = fs.existsSync(path.join(process.cwd(), "public/images/learn/kiran-bedi.jpg")); } catch { /* optional */ }
  return (<div className={`flex items-center gap-3 rounded-2xl border border-line bg-white ${compact ? "p-2" : "p-3"}`}>
    <Image src="/brand/orivana-logo.png" alt="Orivana" width={440} height={440} className={compact ? "h-10 w-10" : "h-14 w-14"} />
    {photo && <Image src="/images/learn/kiran-bedi.jpg" alt="Dr. Kiran Bedi" width={160} height={160} className={`rounded-full object-cover ${compact ? "h-10 w-10" : "h-14 w-14"}`} />}
    <p className="text-xs font-semibold leading-snug text-muted sm:text-sm">In association with <b className="text-ink">Orivana Nari Shakti</b>.<br />Inspired by and under the guidance of <b className="text-ink">Dr. Kiran Bedi</b>.</p></div>);
}
