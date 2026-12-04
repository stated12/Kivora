import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { REQ_STATUS } from "@/lib/local";
import { dateFmt } from "@/lib/format";
import { sendChat } from "../../actions";
import AutoRefresh from "@/components/AutoRefresh";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "Chat", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string }> }) {
  const { id } = await params; const sp = await searchParams; const me = await requireUser(`/local/chat/${id}`); if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: r } = await db().from("ls_requests").select("*, prov:kv_ls_providers(user_id,display_name,slug)").eq("id", id).maybeSingle(); if (!r || (r.seeker_id !== me.id && r.prov?.user_id !== me.id)) notFound();
  const mineAsProv = r.prov.user_id === me.id; const otherId = mineAsProv ? r.seeker_id : r.prov.user_id; const { data: op } = await db().from("profiles").select("full_name").eq("id", otherId).maybeSingle(); const other = mineAsProv ? op?.full_name || "Customer" : r.prov.display_name;
  const { data: msgs } = await db().from("ls_messages").select("id,sender_id,body,created_at").eq("request_id", id).order("id").limit(300); const open = ["pending", "accepted", "completed"].includes(r.status);
  await db().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).eq("href", `/local/chat/${id}`).is("read_at", null);
  return (<div className="wrap max-w-2xl py-6">{open && <AutoRefresh />}<p className="text-sm"><Link href={mineAsProv ? "/local/dashboard" : "/local/requests"} className="underline">Back</Link></p><h1 className="mt-1 text-2xl">Chat with {other}</h1><p className="text-xs text-muted">Request: <span className="chip">{REQ_STATUS[r.status]}</span> Phone numbers are shared only if the request is accepted. Never pay anyone in advance through chat links.</p>
    <div className="card mt-3 space-y-2 p-3"><div className="rounded-xl bg-soft p-3 text-sm"><p className="label">Original request</p><p className="whitespace-pre-line">{r.message}</p></div>
      {(msgs || []).map((m: any) => <div key={m.id} className={`flex ${m.sender_id === me.id ? "justify-end" : ""}`}><div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.sender_id === me.id ? "bg-navy text-white" : "bg-soft"}`}><p className="whitespace-pre-line break-words">{m.body}</p><p className="mt-1 text-[10px] opacity-70">{dateFmt(m.created_at, "Asia/Kolkata")}</p></div></div>)}{!msgs?.length && <p className="p-2 text-sm text-muted">No messages yet. Say hello and share any details that help.</p>}</div>
    <div className="mt-3"><Flash err={sp.e} /></div>
    {open ? <form action={sendChat} className="mt-2 flex items-end gap-2"><input type="hidden" name="id" value={id} /><textarea name="body" required maxLength={1000} rows={2} className="input grow" placeholder="Write a message" /><Submit className="btn btn-primary" pending="...">Send</Submit></form> : <p className="notice notice-info mt-2">This request is {r.status}, so chat is closed.</p>}</div>);
}
