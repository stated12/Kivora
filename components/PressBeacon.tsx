"use client";
import { useEffect } from "react";
export default function PressBeacon({ id }: { id: string }) {
  useEffect(() => { try { const k = "pv_" + id; if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch {} fetch("/api/press/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }), keepalive: true }).catch(() => {}); }, [id]);
  return null;
}
