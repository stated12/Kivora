import { redirect } from "next/navigation";
import { setNewPassword } from "../actions";
import { currentUser } from "@/lib/supabase-server";
import Submit from "@/components/Pending";
export const metadata = { title: "New password" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams; if (!(await currentUser())) redirect("/forgot?e=link");
  return (<div className="wrap max-w-md py-12"><h1 className="text-3xl">Choose a new password</h1>
    <form action={setNewPassword} className="card mt-6 space-y-4 p-5">{sp.e && <p className="notice notice-bad">{sp.e === "expired" ? "That link has expired. Request a new one." : "Passwords must match and be at least 8 characters."}</p>}
      <div><label className="label">New password (8+ characters)</label><input name="password" type="password" required minLength={8} className="input" autoComplete="new-password" /></div>
      <div><label className="label">Repeat password</label><input name="again" type="password" required minLength={8} className="input" autoComplete="new-password" /></div><Submit className="btn btn-primary w-full">Save password</Submit></form></div>);
}
