"use client";
import { useState } from "react";
import Art from "./Art";
/** Image slot. Drop a generated image into public/images/<name>.jpg (or .webp/.png) and it appears here automatically.
 *  Until then a clean placeholder is shown. The prompt for each slot is listed in docs/IMAGE_PROMPTS.md (set NEXT_PUBLIC_SHOW_IMAGE_PROMPTS=1 to also see it on the page). */
export default function ImgSlot({ name, prompt, alt, ratio = "16/10", className = "", art }: { name: string; prompt: string; alt: string; ratio?: string; className?: string; art?: "local" | "jobs" | "press" | "tools" | "promote" }) {
  const exts = ["jpg", "webp", "png"]; const [i, setI] = useState(0); const missing = i >= exts.length;
  const show = process.env.NEXT_PUBLIC_SHOW_IMAGE_PROMPTS === "1";
  return (<div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#ffe9c7] to-[#dbe8ff] ${className}`} style={{ aspectRatio: ratio }}>
    {!missing && /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/images/${name}.${exts[i]}`} alt={alt} loading="lazy" onError={() => setI(i + 1)} className="absolute inset-0 h-full w-full object-cover" />}
    {missing && art && <div className="absolute inset-0"><Art scene={art} label={alt} className="h-full w-full" /></div>}
    {missing && !art && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-ink/70" role="img" aria-label={alt}>
      <span className="h-10 w-10 rounded-full bg-gradient-to-br from-amber to-brand" aria-hidden />
      <span className="text-xs font-bold uppercase tracking-widest">{name}</span>
      {show && <span className="max-w-md text-[11px] leading-snug text-ink/60">{prompt}</span>}</div>}
  </div>);
}
