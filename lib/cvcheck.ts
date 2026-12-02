/** Rule-based CV profile check. It is not AI and not a promise of results: it checks completeness and common weaknesses. */
const VERBS = /\b(managed|led|built|created|designed|developed|improved|increased|reduced|trained|delivered|launched|opened|repaired|installed|organised|organized|handled|sold|coordinated|taught|supported|operated|negotiated|analysed|analyzed|maintained|completed)\b/i;
const STOP = new Set("with that this from have will your their they them been were what when which about into also more than such each other over only some very able work working role roles job jobs team must should would could years year experience skills skill required requirements including include strong good well like need needs looking candidate candidates company responsibilities responsible ability across within where while these those using use used make making help helping".split(" "));
export type Check = { ok: boolean; label: string; tip: string };
const txt = (v: any): string => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : Object.values(x || {}).join(" "))).join("\n") : String(v ?? ""));
export function cvCheck(c: any) {
  const exp = txt(c?.experience), sum = String(c?.summary || ""), head = String(c?.headline || ""), skills: string[] = c?.skills || [];
  const checks: Check[] = [
    { ok: head.length >= 8, label: "Clear headline", tip: "Add the job title you want, e.g. 'Delivery driver with 5 years in city logistics'." },
    { ok: sum.length >= 120 && sum.length <= 900, label: "Summary of 2 to 4 lines", tip: sum.length < 120 ? "Write 2 to 4 sentences: what you do, your strongest skill, what you want next." : "Shorten the summary to the most useful 4 or 5 sentences." },
    { ok: skills.length >= 5, label: "At least 5 skills", tip: "List 5 to 15 real skills. Employers and matching use these." },
    { ok: exp.trim().split(/\n/).filter(Boolean).length >= 1, label: "Work experience listed", tip: "Add each job: role, employer, dates, and what you achieved. If you are new, add projects, training or volunteering." },
    { ok: /\d/.test(exp), label: "Numbers that show results", tip: "Add true figures: how many customers, deliveries, items, team size, percentage improvement." },
    { ok: VERBS.test(exp + " " + sum), label: "Action verbs", tip: "Start points with verbs such as managed, built, trained, reduced, delivered." },
    { ok: txt(c?.education).trim().length > 0, label: "Education or training", tip: "Add your highest education and relevant courses." },
    { ok: !!c?.cv_path, label: "CV file uploaded", tip: "Upload a PDF CV so employers can open it. Keep it to 1 or 2 pages." },
    { ok: !!c?.current_city && !!c?.country, label: "Location set", tip: "Add your city and country so location matching works." },
    { ok: c?.availability != null && c.availability !== "not_looking" && !!c?.availability_confirmed_at, label: "Availability confirmed", tip: "Confirm your availability so employers know you are reachable." },
    { ok: c?.expected_salary_paise != null && !!c?.salary_currency, label: "Pay expectation with currency", tip: "Optional but helps matching. Choose your currency." },
  ];
  const score = Math.round((checks.filter((x) => x.ok).length / checks.length) * 100);
  return { score, checks };
}
export function keywordGap(c: any, jd: string) {
  const mine = (txt(c?.experience) + " " + (c?.skills || []).join(" ") + " " + String(c?.summary || "") + " " + String(c?.headline || "")).toLowerCase();
  const freq = new Map<string, number>(); (jd.toLowerCase().match(/[a-z][a-z+#]{3,}/g) || []).forEach((w) => { if (!STOP.has(w)) freq.set(w, (freq.get(w) || 0) + 1); });
  const ranked = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([w]) => w);
  return { have: ranked.filter((w) => mine.includes(w)), missing: ranked.filter((w) => !mine.includes(w)).slice(0, 12) };
}
