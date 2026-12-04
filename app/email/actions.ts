"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
export async function setEmailPref(fd: FormData) { const p = await requireUser("/notifications"); await db().from("profiles").update({ email_optout: fd.get("on") !== "1" }).eq("id", p.id); redirect("/notifications"); }
