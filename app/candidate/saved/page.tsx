import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import JobCard from "@/components/JobCard";
export const metadata = { title: "Saved jobs" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const p = await requireUser("/candidate/saved");
  const { data } = await db().from("saved_jobs").select("job:kv_jobs(*, org:kv_organisations(name,slug,verification_status))").eq("user_id", p.id).order("created_at", { ascending: false });
  const jobs = (data || []).map((r: any) => r.job).filter((j: any) => j && j.status === "published");
  return (<div className="wrap py-8"><h1 className="text-3xl">Saved jobs</h1>{jobs.length ? <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{jobs.map((j: any) => <JobCard key={j.id} j={j} />)}</div> : <div className="card mt-4 p-8 text-center"><p className="font-bold">Nothing saved yet.</p><Link href="/jobs" className="btn btn-primary mt-3">Find jobs</Link></div>}</div>);
}
