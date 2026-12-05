import { db } from "@/lib/db";
import { credTypeName, VERIF } from "@/lib/learn";
import { dayFmt } from "@/lib/format";
import { SITE_URL } from "@/lib/env";
export const metadata = { title: "Verify a credential", robots: { index: false } };
export const dynamic = "force-dynamic";
/** Public check. Shows only what is needed to confirm the record. The learner's name appears only if they made the credential public. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params; const { data: c } = await db().from("le_credentials").select("*").eq("code", code.toUpperCase().slice(0, 20)).maybeSingle();
  if (!c) return <div className="wrap max-w-xl py-12"><h1 className="text-2xl">Credential not found</h1><p className="mt-2 text-muted">Check the ID and try again. A private credential is shown as not found on purpose.</p></div>;
  const pub = c.public && c.status !== "revoked"; const ok = c.status === "valid" && (!c.expires_on || new Date(c.expires_on) > new Date()) && c.review_status !== "rejected";
  if (!pub && c.status !== "revoked") return <div className="wrap max-w-xl py-12"><h1 className="text-2xl">Credential not found</h1><p className="mt-2 text-muted">Check the ID and try again. A private credential is shown as not found on purpose.</p></div>;
  return (<div className="wrap max-w-xl py-10"><p className={`notice ${ok ? "notice-ok" : "notice-bad"}`}>{c.status === "revoked" ? "This credential was revoked." : ok ? "This record exists and is currently valid." : "This credential is expired or not accepted."}</p>
    <div className="card mt-4 space-y-2 p-5 text-sm"><h1 className="text-2xl">{c.title}</h1><p><b>Issuer:</b> {c.issuer_name} ({c.issuer_type === "provider" ? "training provider on Kivora" : "external organisation"})</p><p><b>Type:</b> {credTypeName(c.credential_type)}</p><p><b>Issued:</b> {dayFmt(c.issued_on)}{c.expires_on ? ` · Expires ${dayFmt(c.expires_on)}` : ""}</p>{c.basis && <p><b>Basis:</b> {c.basis}</p>}{pub && <p><b>Holder:</b> {c.learner_name}</p>}{c.skills?.length > 0 && <p><b>Skills:</b> {c.skills.join(", ")}</p>}<p><b>Checking level:</b> {VERIF[c.verification]}</p><p><b>ID:</b> {c.code}</p>{c.revoke_reason && <p><b>Reason:</b> {c.revoke_reason}</p>}
      {c.verify_url && <p><a href={c.verify_url} target="_blank" rel="noopener noreferrer nofollow" className="font-bold text-brand-dark underline">Check with the original issuer</a></p>}</div>
    <p className="mt-4 text-xs text-muted">Kivora is not an accredited certification authority. This page confirms the record and who issued it. It does not confirm a government-recognised qualification or a licence to practise. {SITE_URL}/learn/verify/{c.code}</p></div>);
}
