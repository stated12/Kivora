"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
/** Closes the account menu after a link is tapped, after a page change, on Escape and when tapping elsewhere. */
export default function MenuClose() {
  const path = usePathname();
  useEffect(() => { document.querySelectorAll("header details[open]").forEach((d) => d.removeAttribute("open")); }, [path]);
  useEffect(() => {
    const close = (except?: Element | null) => document.querySelectorAll("header details[open]").forEach((d) => { if (d !== except) d.removeAttribute("open"); });
    const click = (e: MouseEvent) => { const t = e.target as Element | null; const d = t?.closest("header details"); if (d && t?.closest("a")) { setTimeout(() => close(), 0); return; } close(d); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("click", click); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("click", click); document.removeEventListener("keydown", key); };
  }, []);
  return null;
}
