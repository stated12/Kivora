"use client";
import { useState } from "react";
/** Share links open each network's own share screen. Nothing is sent to Kivora. */
export default function ShareBar({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false); const u = encodeURIComponent(url), t = encodeURIComponent(title);
  const links: [string, string][] = [["WhatsApp", `https://wa.me/?text=${t}%20${u}`], ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`], ["X", `https://twitter.com/intent/tweet?text=${t}&url=${u}`], ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`]];
  async function copy() { try { if (navigator.share) { await navigator.share({ title, url }); return; } await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} }
  return (<div className="flex flex-wrap items-center gap-2"><span className="label !mb-0">Share</span>{links.map(([n, h]) => <a key={n} href={h} target="_blank" rel="noopener noreferrer" className="chip !px-3 !py-1.5 text-sm hover:bg-brand hover:text-white">{n}</a>)}<button type="button" onClick={copy} className="chip !px-3 !py-1.5 text-sm hover:bg-brand hover:text-white">{copied ? "Copied" : "Copy link"}</button></div>);
}
