import Link from "next/link";
import { requireOrg } from "@/lib/session";
import { db } from "@/lib/db";
import { saveOrg, submitVerification, addMember, removeMember } from "../actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
import { signedUrl } from "@/lib/upload";
export const metadata = { title: "Organisation settings" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const sp = await searchParams; const { org } = await requireOrg("/org/settings");
  const canEdit = ["owner", "admin"].includes(org.my_role);
  const { data: members } = await db().from("org_members").select("user_id, role, prof:kv_profiles(full_name,email)").eq("org_id", org.id);
  const doc = org.verification_doc ? await signedUrl(org.verification_doc) : null;
  return (<div className="wrap max-w-3xl py-8"><Link href="/org" className="text-sm font-bold underline">← Dashboard</Link><h1 className="mt-2 text-3xl">Organisation settings</h1><div className="mt-3"><Flash err={sp.e} ok={sp.ok} /></div>
    <section className="card mt-4 space-y-3 p-5"><h2 className="text-xl">Verification <span className={`chip ml-1 ${org.verification_status === "verified" ? "chip-ok" : "chip-warn"}`}>{org.verification_status}</span></h2>
      <p className="text-sm text-muted">Jobs go live only for verified organisations. Upload one proof of business (GST certificate, incorporation certificate, shop and establishment licence). Agencies should also hold the authority to hire for their clients. The file is private: only our verification team can open it.</p>
      {org.verification_note && <p className="notice notice-info">Reviewer note: {org.verification_note}</p>}
      {canEdit && org.verification_status !== "verified" ? <form action={submitVerification} className="space-y-3"><input type="hidden" name="org_id" value={org.id} /><div><label className="label">Registration number (GSTIN, CIN or similar)</label><input name="registration_no" defaultValue={org.registration_no || ""} maxLength={40} className="input" /></div><div><label className="label">Verification document (PDF or image, max 3 MB)</label><input name="doc" type="file" accept="application/pdf,image/*" className="input" />{doc && <p className="mt-1 text-xs">A document is already uploaded. <a className="underline" href={doc} target="_blank" rel="noopener noreferrer">Open (10-minute link)</a></p>}</div><Submit className="btn btn-primary" pending="Uploading...">Submit for verification</Submit></form> : null}</section>
    <section className="card mt-5 space-y-3 p-5"><h2 className="text-xl">Public profile</h2>{canEdit ? <form action={saveOrg} className="space-y-3"><input type="hidden" name="org_id" value={org.id} />
      <div><label className="label">About the organisation</label><textarea name="about" defaultValue={org.about || ""} maxLength={1500} className="input" /></div>
      <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Website</label><input name="website" defaultValue={org.website || ""} className="input" /></div><div><label className="label">Office phone</label><input name="contact_phone" defaultValue={org.contact_phone || ""} className="input" /></div></div>
      <div><label className="label">Office address</label><input name="address" defaultValue={org.address || ""} className="input" /></div>
      <div className="grid gap-3 sm:grid-cols-3"><div><label className="label">City</label><input name="city" defaultValue={org.city || ""} className="input" /></div><div><label className="label">State</label><input name="state" defaultValue={org.state || ""} className="input" /></div><div><label className="label">PIN code</label><input name="postal_code" defaultValue={org.postal_code || ""} className="input" /></div></div>
      <Submit className="btn btn-dark" pending="Saving...">Save profile</Submit></form> : <p className="text-sm text-muted">Only the owner or an admin can edit this.</p>}</section>
    <section className="card mt-5 space-y-3 p-5"><h2 className="text-xl">Team</h2><p className="text-sm text-muted">Everyone here shares the organisation's job allowance. Adding people never adds posts.</p>
      <ul className="divide-y divide-line text-sm">{(members || []).map((m: any) => <li key={m.user_id} className="flex items-center justify-between gap-2 py-2"><span><b>{m.prof?.full_name || "Member"}</b> <span className="text-muted">{m.prof?.email}</span> <span className="chip ml-1">{m.role}</span></span>{canEdit && m.role !== "owner" && <form action={removeMember}><input type="hidden" name="org_id" value={org.id} /><input type="hidden" name="user" value={m.user_id} /><button className="btn btn-line btn-sm">Remove</button></form>}</li>)}</ul>
      {canEdit && <form action={addMember} className="flex flex-wrap items-end gap-2"><input type="hidden" name="org_id" value={org.id} /><div className="grow"><label className="label">Add by email (they must already have a Kivora account)</label><input name="email" type="email" required className="input" /></div><div><label className="label">Role</label><select name="role" className="input"><option value="recruiter">Recruiter</option><option value="hiring_manager">Hiring manager</option><option value="admin">Admin</option></select></div><Submit className="btn btn-dark btn-sm" pending="Adding...">Add</Submit></form>}</section></div>);
}
