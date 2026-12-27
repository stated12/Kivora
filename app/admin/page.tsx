import Link from "next/link";
import { db } from "@/lib/db";
import { browseStats } from "@/lib/jobs";
export const dynamic = "force-dynamic";
export default async function Page() {
  const c = async (t: string, f?: (q: any) => any) => { let q = db().from(t).select("id", { count: "exact", head: true }); if (f) q = f(q); const { count } = await q; return count || 0; };
  const [cands, emp, ag, pendingOrg, live, review, apps, reports, joined] = await Promise.all([
    db().from("candidates").select("user_id", { count: "exact", head: true }).then((r: any) => r.count || 0), c("organisations", (q) => q.eq("kind", "employer").eq("claimed", true)), c("organisations", (q) => q.eq("kind", "agency")), c("organisations", (q) => q.eq("verification_status", "pending")),
    browseStats().then((s) => s?.total ?? 0), c("jobs", (q) => q.eq("status", "submitted")), c("applications"), c("job_reports", (q) => q.eq("status", "open")), c("applications", (q) => q.eq("status", "joined"))]);
  const synced = await c("organisations", (q) => q.eq("claimed", false));
  const T: [string, number, string?][] = [["Candidate profiles", cands, "/admin/candidates"], ["Registered employers", emp, "/admin/directory?kind=employer&src=registered"], ["Agencies", ag, "/admin/directory?kind=agency"], ["Companies synced from job feeds (Adzuna and others)", synced, "/admin/directory?src=synced"], ["Verification waiting", pendingOrg, "/admin/orgs"], ["Live jobs (same count as the public site)", live, "/admin/imports"], ["Jobs waiting for review", review, "/admin/jobs"], ["Applications", apps], ["Candidate-confirmed joined", joined], ["Open reports", reports, "/admin/jobs"]];
  return (<div><h1 className="text-3xl">Overview</h1><p className="mt-1 text-sm text-muted">Every number is counted from real records. Nothing is estimated or seeded.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{T.map(([l, n, h]) => <div key={l} className="card p-4"><p className="label">{l}</p><p className="text-3xl font-extrabold">{n}</p>{h && <Link href={h} className="text-sm font-bold underline">Open</Link>}</div>)}</div></div>);
}
