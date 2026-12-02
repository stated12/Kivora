import { straightKm, validCoord } from "./geo";
export const MATCH_VERSION = "v1-2026-12";
/** Initial weights. Configurable assumptions, not truths. Missing information is UNKNOWN: it is left out and the rest is re-scaled, never counted as a mismatch. */
export const WEIGHTS = { skills: 30, experience: 20, location: 20, salary: 10, schedule: 10, specific: 10 } as const;
export type Dim = { key: keyof typeof WEIGHTS; label: string; weight: number; score: number | null; note: string };
export type LocationClass = "local" | "nearby" | "commute_check" | "relocation_required" | "remote" | "unknown";
export type MatchResult = { score: number | null; known: number; version: string; dims: Dim[]; location: LocationClass; distanceKm: number | null; gaps: string[] };
const PER_MONTH: Record<string, number> = { hour: 8 * 26, day: 26, week: 4.33, month: 1, year: 1 / 12 };
const lc = (a: string[] | null | undefined) => (a || []).map((s) => s.trim().toLowerCase()).filter(Boolean);
const monthly = (paise: number | null, period: string | null) => (paise && period && PER_MONTH[period] ? paise * PER_MONTH[period] : null);

export function matchJobCandidate(job: any, cand: any, category?: any): MatchResult {
  const dims: Dim[] = []; const gaps: string[] = [];
  const need = lc(job.skills), have = lc(cand?.skills);
  if (!need.length) dims.push({ key: "skills", label: "Essential skills", weight: WEIGHTS.skills, score: null, note: "The employer did not list essential skills." });
  else if (!have.length) { dims.push({ key: "skills", label: "Essential skills", weight: WEIGHTS.skills, score: null, note: "No skills on the profile yet." }); gaps.push("Add skills to the profile to see this match."); }
  else { const hit = need.filter((s) => have.some((h) => h === s || h.includes(s) || s.includes(h))); const miss = need.filter((s) => !hit.includes(s));
    dims.push({ key: "skills", label: "Essential skills", weight: WEIGHTS.skills, score: hit.length / need.length, note: `${hit.length} of ${need.length} essential skills match${miss.length ? `. Missing: ${miss.join(", ")}` : ""}.` }); miss.forEach((m) => gaps.push(`Missing skill: ${m}`)); }
  const yrs = cand?.experience_years == null ? null : Number(cand.experience_years);
  if (job.exp_min == null && job.exp_max == null) dims.push({ key: "experience", label: "Experience", weight: WEIGHTS.experience, score: null, note: "No experience requirement stated." });
  else if (yrs == null) dims.push({ key: "experience", label: "Experience", weight: WEIGHTS.experience, score: null, note: "Experience years not on the profile." });
  else { const min = job.exp_min ?? 0; const s = yrs >= min ? 1 : Math.max(0, yrs / min);
    dims.push({ key: "experience", label: "Experience", weight: WEIGHTS.experience, score: s, note: yrs >= min ? `${yrs} years meets the ${min}+ years asked.` : `${yrs} years against ${min}+ asked.` }); if (yrs < min) gaps.push(`Asks for ${min}+ years of experience`); }
  let location: LocationClass = "unknown"; let distanceKm: number | null = null; let locScore: number | null = null; let locNote = "";
  if (job.work_mode === "remote") { location = "remote"; locScore = 1; locNote = "Remote role: location does not limit the candidate."; }
  else {
    const both = validCoord(job.lat, job.lng) && validCoord(cand?.lat, cand?.lng);
    if (both) { distanceKm = Math.round(straightKm(job.lat, job.lng, cand.lat, cand.lng) * 10) / 10; const max = cand.max_commute_km;
      if (distanceKm <= 5) { location = "local"; locScore = 1; } else if (max != null && distanceKm <= max) { location = "nearby"; locScore = 0.85; } else if (max != null) { location = cand.relocation ? "relocation_required" : "commute_check"; locScore = cand.relocation ? 0.5 : 0.25; } else { location = "commute_check"; locScore = 0.5; }
      locNote = `About ${distanceKm} km in a straight line (not road distance).` + (max != null ? ` Commute limit is ${max} km.` : " No commute limit set.");
    } else if (job.city && cand?.current_city) { const same = job.city.trim().toLowerCase() === cand.current_city.trim().toLowerCase();
      location = same ? "nearby" : cand.relocation ? "relocation_required" : "commute_check"; locScore = same ? 0.8 : cand.relocation ? 0.5 : 0.25; locNote = same ? `Same city (${job.city}). Exact distance unknown.` : `Different city (${job.city}).` + (cand.relocation ? " Open to relocating." : ""); }
    else locNote = "Not enough location detail to compare yet.";
    if (location === "commute_check" || location === "relocation_required") gaps.push(location === "relocation_required" ? "Relocation needed" : "Check the commute");
  }
  dims.push({ key: "location", label: "Location and commute", weight: WEIGHTS.location, score: locScore, note: locNote });
  const jobMax = monthly(job.salary_max_paise, job.salary_period), exp = monthly(cand?.expected_salary_paise, cand?.salary_period);
  const curMismatch = !!(job.currency && cand?.salary_currency && job.currency !== cand.salary_currency);
  if (curMismatch) dims.push({ key: "salary", label: "Salary", weight: WEIGHTS.salary, score: null, note: `Pay is in ${job.currency}; your expectation is in ${cand.salary_currency}. Not compared.` });
  else if (jobMax == null || exp == null) dims.push({ key: "salary", label: "Salary", weight: WEIGHTS.salary, score: null, note: jobMax == null ? "Salary not stated." : "Salary expectation not set." });
  else { const s = jobMax >= exp ? 1 : Math.max(0, jobMax / exp); dims.push({ key: "salary", label: "Salary", weight: WEIGHTS.salary, score: s, note: jobMax >= exp ? "The range covers the expectation." : "The top of the range is below the expectation." }); if (jobMax < exp) gaps.push("Pay may be below the expectation"); }
  const parts: number[] = []; const notes: string[] = [];
  if (cand?.work_modes?.length) { const ok = cand.work_modes.includes(job.work_mode); parts.push(ok ? 1 : 0); notes.push(ok ? "work mode fits" : `prefers ${cand.work_modes.join("/")}`); if (!ok) gaps.push("Work mode differs from the preference"); }
  if (cand?.employment_types?.length && job.employment_type) { const ok = cand.employment_types.includes(job.employment_type); parts.push(ok ? 1 : 0); notes.push(ok ? "job type fits" : "different job type preferred"); if (!ok) gaps.push("Job type differs from the preference"); }
  if (cand?.availability) { if (cand.availability === "not_looking") { parts.push(0); notes.push("marked not looking"); } else { parts.push(1); notes.push("available"); } }
  dims.push({ key: "schedule", label: "Shift, type and availability", weight: WEIGHTS.schedule, score: parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null, note: parts.length ? notes.join(", ") + "." : "Preferences not set." });
  if (category?.regulated) { const has = Array.isArray(cand?.certifications) && cand.certifications.length > 0;
    dims.push({ key: "specific", label: "Job-specific requirements", weight: WEIGHTS.specific, score: has ? 1 : 0, note: has ? "A credential is listed (self-declared, not verified)." : "Regulated field and no credential listed." }); if (!has) gaps.push("Regulated role: add a professional registration"); }
  else dims.push({ key: "specific", label: "Job-specific requirements", weight: WEIGHTS.specific, score: null, note: "No comparable requirement for this category." });
  const known = dims.filter((d) => d.score != null); const kw = known.reduce((a, d) => a + d.weight, 0);
  const score = kw === 0 ? null : Math.round((known.reduce((a, d) => a + d.weight * (d.score as number), 0) / kw) * 100);
  return { score, known: kw, version: MATCH_VERSION, dims, location, distanceKm, gaps };
}
export const LOCATION_LABEL: Record<LocationClass, string> = { local: "Local", nearby: "Nearby", commute_check: "Commute check", relocation_required: "Relocation required", remote: "Remote", unknown: "Location unknown" };
