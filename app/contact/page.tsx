export const metadata = { title: "Contact us" };
export default function Page() {
  const name = process.env.NEXT_PUBLIC_BUSINESS_NAME, email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL, phone = process.env.NEXT_PUBLIC_SUPPORT_PHONE, addr = process.env.NEXT_PUBLIC_BUSINESS_ADDRESS;
  const rows: [string, string | undefined][] = [["Business name", name], ["Support email", email], ["Phone", phone], ["Registered address", addr]];
  return (<div className="wrap prose-page max-w-3xl py-10"><h1 className="text-4xl">Contact us</h1>
    <p>For account help, verification, billing or refunds, write to us with your registered email and organisation name.</p>
    <dl className="mt-4 grid gap-3">{rows.map(([k, v]) => <div key={k} className="card p-4"><dt className="label">{k}</dt><dd className="font-bold">{v || "To be published before launch"}</dd></div>)}</dl>
    <p className="mt-4 text-sm text-muted">We reply to support messages within 2 working days.</p></div>);
}
