"use client";
import { useState } from "react";
/** Consent-based location: runs only when the person taps, reads the position ONCE, fills two form fields, never tracks. */
export default function GpsButton({ latName = "lat", lngName = "lng", label = "Use my current location" }: { latName?: string; lngName?: string; label?: string }) {
  const [msg, setMsg] = useState("");
  function go(e: React.MouseEvent<HTMLButtonElement>) {
    const f = (e.currentTarget as HTMLButtonElement).closest("form"); if (!navigator.geolocation) { setMsg("This device cannot share its location."); return; }
    setMsg("Getting location...");
    navigator.geolocation.getCurrentPosition((p) => {
      const set = (n: string, v: number) => { const el = f?.querySelector<HTMLInputElement>(`input[name="${n}"]`); if (el) el.value = String(Math.round(v * 1e6) / 1e6); };
      set(latName, p.coords.latitude); set(lngName, p.coords.longitude); setMsg(`Location saved in the form (accuracy about ${Math.round(p.coords.accuracy)} m). It is stored only when you submit.`);
    }, (err) => setMsg(err.code === 1 ? "Location permission was denied. You can still type the address." : "Could not get the location. You can still type the address."), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }
  return (<div><button type="button" onClick={go} className="btn btn-line btn-sm">📍 {label}</button>{msg && <p className="mt-1 text-xs font-semibold text-muted" role="status">{msg}</p>}</div>);
}
