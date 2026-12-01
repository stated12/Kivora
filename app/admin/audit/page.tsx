import { db } from "@/lib/db";
import { dateFmt } from "@/lib/format";
export const dynamic = "force-dynamic";
export default async function Page() {
  const { data } = await db().from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200);
  return (<div><h1 className="text-3xl">Audit log</h1><ul className="card mt-4 divide-y divide-line text-sm">{(data || []).map((a: any) => <li key={a.id} className="p-3"><b>{a.action}</b> <span className="text-muted">{a.target} · {dateFmt(a.created_at)}</span>{a.detail && <p className="break-words text-xs text-muted">{JSON.stringify(a.detail)}</p>}</li>)}{!(data || []).length && <li className="p-3 text-muted">Nothing logged yet.</li>}</ul></div>);
}
