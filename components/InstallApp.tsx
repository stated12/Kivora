"use client";
import { useEffect, useState } from "react";
/** Always-visible "Get the app" card for the homepage. Uses the browser's install prompt when it offers one, otherwise shows the exact steps for the device. */
export default function InstallApp() {
  const [evt, setEvt] = useState<any>(null); const [mode, setMode] = useState<"android" | "ios" | "other">("other"); const [done, setDone] = useState(false); const [help, setHelp] = useState(false); const [hide, setHide] = useState(false); const [inApp, setInApp] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true; if (standalone) { setInApp(true); return; }
    const ua = navigator.userAgent; setMode(/iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "other");
    const grab = () => { if ((window as any).__kvInstall) setEvt((window as any).__kvInstall); }; grab(); window.addEventListener("kv-install-ready", grab);
    const ok = () => setDone(true); window.addEventListener("appinstalled", ok);
    return () => { window.removeEventListener("kv-install-ready", grab); window.removeEventListener("appinstalled", ok); };
  }, []);
  if (inApp) return (<section className="border-b border-line bg-ok-soft"><div className="wrap py-2 text-center text-sm font-extrabold text-ok">✓ You are using the Kivora app</div></section>);
  if (hide) return null;
  const install = async () => { if (!evt) { setHelp(true); return; } try { evt.prompt(); await evt.userChoice; } catch { setHelp(true); } (window as any).__kvInstall = null; setEvt(null); };
  return (<section className="border-b border-line bg-white"><div className="wrap flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
    <div className="flex items-center gap-4"><img src="/icons/icon-192.png" alt="" width={56} height={56} className="h-14 w-14 rounded-2xl" /><div><p className="font-display text-lg font-bold">Get the Kivora app</p><p className="text-sm text-muted">Jobs, local services and free courses on your home screen. Free, no app store, and it uses very little space.</p></div></div>
    <div className="shrink-0">{done ? <p className="text-sm font-extrabold text-ok">Installed. Open Kivora from your home screen.</p> : <button type="button" onClick={install} className="btn btn-primary">Download the app</button>}</div></div>
    {help && !done && <div className="wrap pb-4"><div className="notice notice-info text-sm"><b>To install:</b> {mode === "ios" ? "In Safari, tap the Share button, then Add to Home Screen." : mode === "android" ? "In Chrome, tap the ⋮ menu, then Install app (or Add to Home screen)." : "In Chrome or Edge, click the install icon at the right end of the address bar, or open the menu and choose Install Kivora."} If you opened Kivora inside another app (WhatsApp, Facebook, Instagram), open it in Chrome or Safari first.</div></div>}</section>);
}
