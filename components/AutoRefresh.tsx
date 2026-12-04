"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
/** Re-reads the page every few seconds while it is open and visible, so a chat feels live without extra services. */
export default function AutoRefresh({ seconds = 12 }: { seconds?: number }) {
  const r = useRouter(); useEffect(() => { const t = setInterval(() => { if (document.visibilityState === "visible" && !(document.activeElement instanceof HTMLTextAreaElement && (document.activeElement as HTMLTextAreaElement).value)) r.refresh(); }, seconds * 1000); return () => clearInterval(t); }, [r, seconds]); return null;
}
