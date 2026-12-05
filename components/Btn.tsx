"use client";
import type { ButtonHTMLAttributes } from "react";
/** Submit button that always sends its name/value with the form. Some phone browsers drop the value of the clicked button when a server action runs, which showed as "Unknown action". */
export default function Btn({ name, value, onClick, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { name: string; value: string }) {
  return (<button {...p} type="submit" onClick={(e) => { const f = e.currentTarget.form; if (f) { let i = f.querySelector<HTMLInputElement>(`input[type=hidden][data-sub="${name}"]`); if (!i) { i = document.createElement("input"); i.type = "hidden"; i.name = name; i.dataset.sub = name; f.appendChild(i); } i.value = value; } onClick?.(e); const b = e.currentTarget; f?.addEventListener("submit", () => setTimeout(() => { b.disabled = true; }, 50), { once: true }); }} />);
}
