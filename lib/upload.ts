import { db, PRIVATE_BUCKET } from "./db";
const DOC = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
/** CVs and verification documents go to the PRIVATE bucket. Returns the storage path (never a public link). Max 3 MB. */
export async function uploadPrivate(file: FormDataEntryValue | null, folder: string): Promise<{ path?: string; error?: string }> {
  if (!file || typeof file === "string" || !(file as File).size) return {}; const f = file as File;
  if (!DOC.includes(f.type)) return { error: "Upload a PDF, JPG, PNG or WebP file." };
  if (f.size > 3 * 1024 * 1024) return { error: "The file is larger than 3 MB." };
  const ext = f.type === "application/pdf" ? "pdf" : f.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await db().storage.from(PRIVATE_BUCKET).upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false });
  if (error) { console.error("[upload] failed", folder, error.message); return { error: "Upload failed. Please try again." }; }
  return { path };
}
/** Link valid for 10 minutes, created only for people allowed to see that file. */
export async function signedUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null; const { data } = await db().storage.from(PRIVATE_BUCKET).createSignedUrl(path, 600); return data?.signedUrl || null;
}
