"use client";
import { useEffect, useState } from "react";
const KEY = "kv-install-dismissed";
export default function PwaRegister() {
  const [evt, setEvt] = useState<any>(null); const [ios, setIos] = useState(false); const [show, setShow] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true; if (standalone) return;
    const early = (e: Event) => { e.preventDefault(); (window as any).__kvInstall = e; window.dispatchEvent(new Event("kv-install-ready")); }; window.addEventListener("beforeinstallprompt", early);
    let hidden = false; try { const t = Number(localStorage.getItem(KEY) || 0); hidden = Date.now() - t < 14 * 864e5; } catch { /* storage blocked */ }
    if (hidden) return;
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e); setTimeout(() => setShow(true), 8000); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const ua = navigator.userAgent; if (/iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS/.test(ua)) { setIos(true); setTimeout(() => setShow(true), 12000); }
    const done = () => { setShow(false); setEvt(null); }; window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", done); };
  }, []);
  const close = () => { setShow(false); try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } };
  const install = async () => { if (!evt) return; evt.prompt(); try { await evt.userChoice; } catch { /* ignore */ } setEvt(null); close(); };
  if (!show || (!evt && !ios)) return null;
  return (<div role="dialog" aria-label="Install Kivora" className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-xl">
    <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 rounded-xl" />
    <div className="min-w-0 grow"><p className="text-sm font-extrabold">Add Kivora to your home screen</p><p className="text-xs text-muted">{ios ? "Tap Share, then Add to Home Screen." : "Opens like an app. Free, no download from a store."}</p></div>
    {!ios && <button onClick={install} className="btn btn-primary btn-sm">Install</button>}<button onClick={close} aria-label="Not now" className="px-2 text-xl text-muted">×</button></div>);
}
