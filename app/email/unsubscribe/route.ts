import { db } from "@/lib/db";
import { unsubToken } from "@/lib/email";
export const dynamic = "force-dynamic";
const page = (t: string) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kivora emails</title><body style="font-family:Arial,sans-serif;max-width:480px;margin:60px auto;padding:0 16px;color:#0f2542"><h2>${t}</h2><p><a href="/notifications">Back to Kivora</a></p></body>`, { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
/** One-click unsubscribe from the link in every email. The signed token proves the link was issued to that user. */
export async function GET(req: Request) {
  const u = new URL(req.url); const id = u.searchParams.get("u") || "", t = u.searchParams.get("t") || "";
  if (!/^[0-9a-f-]{36}$/.test(id) || t !== unsubToken(id)) return page("This link is not valid.");
  await db().from("profiles").update({ email_optout: true }).eq("id", id); return page("You will no longer get emails from Kivora. In-app notifications still work. You can switch emails back on from your Notifications page.");
}
