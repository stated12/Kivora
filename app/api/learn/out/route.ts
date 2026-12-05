import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/ratelimit";
export const dynamic = "force-dynamic";
/** Sends the learner to the provider's official enrolment page and counts one click per visitor per day. Only active courses with a stored https link. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || ""; if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.redirect(new URL("/learn/courses", req.url));
  const { data: c } = await db().from("le_courses").select("url,status").eq("id", id).maybeSingle(); if (!c?.url || c.status !== "active") return NextResponse.redirect(new URL("/learn/courses", req.url));
  const v = createHash("sha256").update(`${await clientIp()}|${req.headers.get("user-agent") || ""}`).digest("hex").slice(0, 24);
  await db().from("le_clicks").upsert({ course_id: id, visitor: v, day: new Date().toISOString().slice(0, 10) }, { onConflict: "course_id,visitor,day", ignoreDuplicates: true });
  return NextResponse.redirect(c.url);
}
