import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
const ALLOWED = new Set(["kv-portfolio", "kv-press", "kv-learn", "kv-ads"]);
/** Serves public images through the app, so they show even if a storage bucket was created as private. Only image files from these buckets. */
export async function GET(_req: Request, { params }: { params: Promise<{ bucket: string; path: string[] }> }) {
  const { bucket, path } = await params; const p = (path || []).join("/");
  if (!ALLOWED.has(bucket) || !/^[A-Za-z0-9/_.\-]{3,200}$/.test(p) || p.includes("..")) return new Response("Not found", { status: 404 });
  const { data, error } = await db().storage.from(bucket).download(p); if (error || !data) return new Response("Not found", { status: 404 });
  const buf = Buffer.from(await data.arrayBuffer()); const t = buf[0] === 0xff ? "image/jpeg" : buf[0] === 0x89 ? "image/png" : buf.slice(0, 4).toString() === "RIFF" ? "image/webp" : null; if (!t) return new Response("Not found", { status: 404 });
  return new Response(buf, { headers: { "content-type": t, "cache-control": "public, max-age=86400, s-maxage=86400", "x-content-type-options": "nosniff" } });
}
