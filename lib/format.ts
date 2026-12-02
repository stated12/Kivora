export { money } from "./world";
export const rupees = (minor: number | null | undefined) => "₹" + ((minor || 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: (minor || 0) % 100 ? 2 : 0, maximumFractionDigits: 2 }); // INR display for platform plan prices only
export const dateFmt = (d: string | Date | null | undefined, tz = "UTC") => d ? new Date(d).toLocaleString("en-GB", { timeZone: tz, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }) : "";
export const dayFmt = (d: string | Date | null | undefined) => d ? new Date(typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T12:00:00Z" : d).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }) : "";
export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
export const clean = (v: FormDataEntryValue | null, max = 200) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
export const cleanLong = (v: FormDataEntryValue | null, max = 6000) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
export { isIntlPhone as isPhone, normIntlPhone as normPhone } from "./world";
export const list = (v: FormDataEntryValue | null, max = 30) => String(v ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, max).map((s) => s.slice(0, 60));
export const num = (v: FormDataEntryValue | null): number | null => { const s = String(v ?? "").trim(); if (!s) return null; const n = Number(s); return Number.isFinite(n) ? n : null; };
export { toMinor } from "./world";
export const randomSuffix = () => Math.random().toString(36).slice(2, 7);
export const EMP_TYPES: [string, string][] = [["full_time", "Full-time"], ["part_time", "Part-time"], ["contract", "Contract"], ["temporary", "Temporary"], ["freelance", "Freelance"], ["internship", "Internship"], ["apprenticeship", "Apprenticeship"]];
export const WORK_MODES: [string, string][] = [["onsite", "On-site"], ["hybrid", "Hybrid"], ["remote", "Remote"]];
export const PERIODS: [string, string][] = [["month", "per month"], ["year", "per year"], ["week", "per week"], ["day", "per day"], ["hour", "per hour"]];
export const label = (pairs: [string, string][], v: string | null | undefined) => pairs.find((p) => p[0] === v)?.[1] || v || "";
export const APP_STATUS: Record<string, string> = { applied: "Applied", under_review: "Under review", shortlisted: "Shortlisted", interview_scheduled: "Interview scheduled", interview_completed: "Interview completed", selected: "Selected", offer_made: "Offer made", offer_accepted: "Offer accepted", joined: "Joined", rejected: "Rejected", withdrawn: "Withdrawn", no_show: "No-show", offer_declined: "Offer declined" };
export const AVAILABILITY: [string, string][] = [["active", "Actively looking"], ["open", "Open to opportunities"], ["interviewing", "Interviewing"], ["offer", "Offer received"], ["not_looking", "Not looking"], ["from_date", "Available from a date"]];
