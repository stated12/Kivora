"use client";
import { useEffect, useRef } from "react";
/** Counts an impression only when at least half the ad is visible for one second. Page loads alone are not counted. */
export default function AdSlot({ id, token, img, headline, body, cta, advertiser, wide }: { id: string; token: string; img: string | null; headline: string; body: string | null; cta: string; advertiser: string; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || typeof IntersectionObserver === "undefined") return; let t: any, sent = false;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && e.intersectionRatio >= 0.5) { t = setTimeout(() => { if (sent) return; sent = true; fetch("/api/ads/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ c: id, t: token }), keepalive: true }).catch(() => {}); io.disconnect(); }, 1000); } else clearTimeout(t); }, { threshold: [0.5] });
    io.observe(el); return () => { clearTimeout(t); io.disconnect(); };
  }, [id, token]);
  return (<div ref={ref} className={`card flex ${wide ? "flex-col sm:flex-row" : "flex-col sm:flex-row"} items-stretch gap-4 overflow-hidden border-dashed p-3`} aria-label="Sponsored">
    {img && /* eslint-disable-next-line @next/next/no-img-element */ <img src={img} alt="" loading="lazy" className="h-32 w-full rounded-xl object-cover sm:h-28 sm:w-44" />}
    <div className="min-w-0 grow"><p className="text-[11px] font-extrabold uppercase tracking-wide text-muted">Sponsored · {advertiser}</p><h3 className="mt-1 text-lg leading-snug">{headline}</h3>{body && <p className="mt-1 text-sm text-muted">{body}</p>}
      <a href={`/api/ads/click?c=${id}&t=${encodeURIComponent(token)}`} target="_blank" rel="sponsored noopener noreferrer" className="btn btn-line btn-sm mt-2">{cta}</a></div></div>);
}
