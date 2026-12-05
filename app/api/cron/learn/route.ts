import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { runSource, checkLinks } from "@/lib/learn-sync";
export const dynamic = "force-dynamic"; export const maxDuration = 300;
/** Daily: refresh sources that have a feed, then re-check course links. Protected by CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET; if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const { data: srcs } = await db().from("le_sources").select("key").eq("enabled", true).eq("method", "api"); const sync: Record<string, any> = {}; for (const s of srcs || []) sync[s.key] = await runSource(s.key);
  const links = await checkLinks(60); return NextResponse.json({ sync, links });
}
