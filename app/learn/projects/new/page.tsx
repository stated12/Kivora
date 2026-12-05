import { requireUser } from "@/lib/session";
import { PROJECT_CATS } from "@/lib/learn";
import { postProject } from "../../actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "Post a project", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams; await requireUser("/learn/projects/new");
  return (<div className="wrap max-w-2xl py-8"><h1 className="text-3xl">Post a project</h1><div className="mt-2"><Flash err={sp.e} /></div><form action={postProject} className="card mt-4 space-y-3 p-4"><div><label className="label">Title *</label><input name="title" required minLength={8} maxLength={120} className="input" /></div><div><label className="label">Category</label><select name="category" className="input">{PROJECT_CATS.map((c) => <option key={c}>{c}</option>)}</select></div><div><label className="label">Describe the work *</label><textarea name="description" required minLength={40} rows={6} className="input" /></div><div><label className="label">Skills needed (commas)</label><input name="skills" className="input" /></div>
    <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Budget in rupees (optional)</label><input name="budget" type="number" min={0} className="input" /></div><div><label className="label">Deadline (optional)</label><input name="deadline" type="date" className="input" /></div></div><p className="text-xs text-muted">Kivora reviews projects before they go live. Do not ask freelancers to pay you or share bank details.</p><Submit className="btn btn-primary w-full">Submit for review</Submit></form></div>);
}
