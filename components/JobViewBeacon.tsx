"use client";
import { useEffect } from "react";
/** Counts one view per visitor per day. Skipped for bots and for the employer's own team on the server. */
export default function JobViewBeacon({ id }: { id: string }) {
  useEffect(() => { try { const k = "jv_" + id; if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch {} fetch("/api/jobs/view", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ j: id }), keepalive: true }).catch(() => {}); }, [id]);
  return null;
}
