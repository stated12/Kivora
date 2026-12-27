import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { audit } from "@/lib/notify";
export const dynamic = "force-dynamic"; export const maxDuration = 60;
const clean = (s?: string | null) => (s || "").replace(/[,()%*\\"']/g, " ").trim().slice(0, 60);
/** CSV cell: quoted, and a leading = + - @ is neutralised so Excel never runs it as a formula. */
const cell = (v: any) => { let s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
export async function GET(req: Request, { params }: { params: Promise<{ what: string }> }) {
  const a = await requireAdmin(); const { what } = await params; const u = new URL(req.url); const q = clean(u.searchParams.get("q"));
  const rows: any[][] = []; let head: string[] = []; const MAX = 20000;
  if (what === "candidates") {
    head = ["name", "email", "phone", "city", "country", "headline", "experience_years", "availability", "visible_to_employers", "skills", "joined", "profile_updated"];
    let ids: string[] | null = null; if (q) { const { data: pf } = await db().from("profiles").select("id").or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`).limit(200); ids = (pf || []).map((x: any) => x.id); }
    for (let from = 0; from < MAX; from += 1000) {
      let qq = db().from("candidates").select("user_id,headline,current_city,country,experience_years,availability,visible,skills,updated_at"); if (q) qq = qq.or(`headline.ilike.%${q}%,current_city.ilike.%${q}%${ids && ids.length ? `,user_id.in.(${ids.join(",")})` : ""}`);
      const { data } = await qq.order("updated_at", { ascending: false }).range(from, from + 999); if (!data?.length) break;
      const { data: pr } = await db().from("profiles").select("id,full_name,email,phone,created_at").in("id", data.map((c: any) => c.user_id)); const P = new Map((pr || []).map((x: any) => [x.id, x]));
      data.forEach((c: any) => { const p: any = P.get(c.user_id) || {}; rows.push([p.full_name, p.email, p.phone, c.current_city, c.country, c.headline, c.experience_years, c.availability, c.visible ? "yes" : "no", c.skills, p.created_at, c.updated_at]); }); if (data.length < 1000) break;
    }
  } else if (what === "organisations") {
    head = ["name", "type", "registered_or_synced", "verification", "city", "state", "country", "website", "registration_no", "added"];
    const kind = u.searchParams.get("kind"), src = u.searchParams.get("src"), st = u.searchParams.get("s");
    for (let from = 0; from < MAX; from += 1000) {
      let qq = db().from("organisations").select("name,kind,claimed,verification_status,city,state,country,website,registration_no,created_at"); if (kind === "employer" || kind === "agency") qq = qq.eq("kind", kind); if (src === "registered") qq = qq.eq("claimed", true); if (src === "synced") qq = qq.eq("claimed", false); if (st) qq = qq.eq("verification_status", st); if (q) qq = qq.or(`name.ilike.%${q}%,city.ilike.%${q}%,registration_no.ilike.%${q}%`);
      const { data } = await qq.order("created_at", { ascending: false }).range(from, from + 999); if (!data?.length) break;
      data.forEach((o: any) => rows.push([o.name, o.kind, o.claimed ? "registered" : "synced", o.claimed ? o.verification_status : "", o.city, o.state, o.country, o.website, o.registration_no, o.created_at])); if (data.length < 1000) break;
    }
  } else return NextResponse.json({ error: "unknown export" }, { status: 404 });
  await audit(a.id, "admin_export_" + what, "csv", { rows: rows.length, q: q || null });
  const csv = "\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="kivora-${what}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
}
