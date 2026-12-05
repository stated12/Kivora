import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { CRED_TYPES } from "@/lib/learn";
import { addCredential } from "../../actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "Add a credential", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams; await requireUser("/learn/me/credential");
  return (<div className="wrap max-w-2xl py-8"><h1 className="text-3xl">Add a credential from another provider</h1><p className="mt-1 text-muted">For certificates you earned outside Kivora. Kivora does not re-issue them: they stay under the original issuer&apos;s name. They show as self-reported until a reviewer checks your proof.</p><div className="mt-2"><Flash err={sp.e} /></div>
    <form action={addCredential} className="card mt-4 space-y-3 p-4"><div><label className="label">Credential name *</label><input name="title" required maxLength={140} className="input" /></div><div><label className="label">Issued by *</label><input name="issuer" required maxLength={100} className="input" placeholder="For example: NPTEL, Microsoft, Google" /></div>
      <div><label className="label">Type *</label><select name="type" required defaultValue="completion" className="input">{CRED_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div><label className="label">Issuer&apos;s verification link</label><input name="verify_url" type="url" placeholder="https://" className="input" /></div><div><label className="label">Link to your proof (certificate, badge page or project)</label><input name="evidence_url" type="url" placeholder="https://" className="input" /></div>
      <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Issue date *</label><input name="issued_on" type="date" required className="input" /></div><div><label className="label">Expiry date (if any)</label><input name="expires_on" type="date" className="input" /></div></div><div><label className="label">Skills covered (commas)</label><input name="skills" className="input" /></div>
      <Submit className="btn btn-primary w-full">Submit for review</Submit></form></div>);
}
