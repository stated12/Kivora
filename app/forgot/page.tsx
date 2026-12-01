import { requestReset } from "../actions";
import Submit from "@/components/Pending";
export const metadata = { title: "Reset password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; sent?: string }> }) {
  const sp = await searchParams;
  return (<div className="wrap max-w-md py-12"><h1 className="text-3xl">Reset your password</h1><p className="mt-1 text-muted">Enter your email and we will send a reset link.</p>
    <form action={requestReset} className="card mt-6 space-y-4 p-5">{sp.sent && <p className="notice notice-ok">If that email has an account, a reset link is on its way.</p>}{sp.e === "rate" && <p className="notice notice-bad">Too many attempts. Please wait.</p>}{sp.e === "link" && <p className="notice notice-bad">That link has expired. Request a new one.</p>}
      <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required className="input" autoComplete="email" /></div><Submit className="btn btn-primary w-full">Send reset link</Submit></form></div>);
}
