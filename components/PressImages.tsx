"use client";
import { useEffect, useState } from "react";
import ImageInput from "./ImageInput";
/** Shows as many image pickers as the selected package allows (0 for the free package). The server enforces the same limit. */
export default function PressImages({ limits, initial }: { limits: Record<string, number>; initial: string }) {
  const [n, setN] = useState(limits[initial] || 0);
  useEffect(() => { const radios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="plan"]')); const on = () => { const c = radios.find((r) => r.checked); setN(limits[c?.value || initial] || 0); }; radios.forEach((r) => r.addEventListener("change", on)); on(); return () => radios.forEach((r) => r.removeEventListener("change", on)); }, [limits, initial]);
  if (n === 0) return <p className="text-sm text-muted">The free package is text only. Choose a paid package to add images.</p>;
  return (<div className="space-y-3"><p className="text-sm text-muted">This package allows up to {n} image{n > 1 ? "s" : ""} (JPG, PNG or WebP). Only upload images you own or have permission to use.</p>{Array.from({ length: n }, (_, i) => <div key={i}><label className="label">Image {i + 1}</label><ImageInput name={`img${i + 1}`} /></div>)}</div>);
}
