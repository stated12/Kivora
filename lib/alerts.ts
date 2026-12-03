export const SEARCH_KEYS = ["q", "city", "cat", "country", "mode", "type", "remote"] as const;
/** Keep only the known, short, plain-text search fields. */
export function cleanParams(raw: Record<string, any>) { const o: Record<string, string> = {}; for (const k of SEARCH_KEYS) { const v = String(raw?.[k] ?? "").trim().slice(0, 80); if (v) o[k] = v; } return o; }
export const toQuery = (p: Record<string, string>) => new URLSearchParams(p).toString();
export const describe = (p: Record<string, string>) => Object.entries(p).map(([k, v]) => (k === "remote" ? "incl. remote" : v)).join(" · ") || "All jobs";
