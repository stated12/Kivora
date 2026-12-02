import Link from "next/link";
import { countryName } from "@/lib/world";
import { EMP_TYPES, WORK_MODES, label, money } from "@/lib/format";
export function salaryText(j: any) {
  if (!j.salary_min_paise && !j.salary_max_paise) return "Salary not disclosed";
  const per = ({ month: "month", year: "year", week: "week", day: "day", hour: "hour" } as any)[j.salary_period] || "month";
  const a = j.salary_min_paise ? money(j.salary_min_paise, j.currency) : "", b = j.salary_max_paise ? money(j.salary_max_paise, j.currency) : "";
  return `${a && b && a !== b ? `${a} to ${b}` : a || b} per ${per}`;
}
export default function JobCard({ j, dist }: { j: any; dist?: number | null }) {
  const o = j.org || {};
  return (<Link href={`/jobs/${j.slug}`} className="card block p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
    <div className="flex flex-wrap items-center gap-1.5"><span className="chip">{label(EMP_TYPES, j.employment_type)}</span>{j.work_mode && <span className="chip">{label(WORK_MODES, j.work_mode)}</span>}{o.verification_status === "verified" && <span className="chip chip-ok">Verified employer</span>}{j.represents_client && <span className="chip chip-warn">Posted by agency</span>}{j.source_type === "imported" && <span className="chip chip-warn">Jobs by {j.source_name}</span>}</div>
    <h3 className="mt-2 text-lg">{j.title}</h3><p className="text-sm font-semibold text-muted">{j.represents_client && j.client_name ? `${j.client_name} via ${o.name}` : o.name}</p>
    <p className="mt-2 text-sm">{[j.locality, j.city, j.country ? countryName(j.country) : ""].filter(Boolean).join(", ") || (j.work_mode === "remote" ? "Remote" : "Location on request")}{dist != null && <span className="ml-2 font-bold text-ok">{dist < 1 ? "under 1" : dist.toFixed(1)} km away (straight line)</span>}</p>
    <p className="mt-1 text-sm font-bold">{salaryText(j)}</p></Link>);
}
