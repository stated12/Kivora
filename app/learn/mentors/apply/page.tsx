import { requireUser } from "@/lib/session";
import { MENTOR_TOPICS } from "@/lib/learn";
import { applyMentor } from "../../actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "Become a mentor", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; await requireUser("/learn/mentors/apply");
  return (<div className="wrap max-w-2xl py-8"><h1 className="text-3xl">Become a mentor</h1><p className="mt-1 text-muted">Sessions are free for learners. Kivora reviews your background before you are listed.</p><div className="mt-2"><Flash err={sp.e} ok={sp.ok} /></div>
    <form action={applyMentor} className="card mt-4 space-y-3 p-4"><div><label className="label">Your name *</label><input name="name" required className="input" /></div><div><label className="label">Headline * (what you mentor on)</label><input name="headline" required minLength={10} maxLength={120} className="input" /></div><div><label className="label">Background and experience</label><textarea name="background" rows={4} className="input" /></div>
      <div><label className="label">Topics (commas)</label><input name="topics" placeholder={MENTOR_TOPICS.slice(0, 3).join(", ")} className="input" /></div><div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Mode</label><select name="mode" className="input"><option value="online">Online</option><option value="offline">In person</option><option value="both">Both</option></select></div><div><label className="label">City</label><input name="city" className="input" /></div></div>
      <div><label className="label">When you are usually available</label><input name="availability" className="input" /></div><div><label className="label">Credentials Kivora can check (links or details)</label><textarea name="credentials_note" rows={2} className="input" /></div><Submit className="btn btn-primary w-full">Apply</Submit></form></div>);
}
