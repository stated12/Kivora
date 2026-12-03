"use client";
import { useRef, useState } from "react";
/** File picker for ad images. Phone photos are several MB, so the image is resized in the browser (max 1400px wide, JPEG) to stay under the 1 MB limit. */
export default function ImageInput({ name = "image" }: { name?: string }) {
  const ref = useRef<HTMLInputElement>(null); const [msg, setMsg] = useState("");
  async function onChange() {
    const el = ref.current; const f = el?.files?.[0]; if (!el || !f) return; setMsg("");
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setMsg("Choose a JPG, PNG or WebP image."); el.value = ""; return; }
    if (f.size <= 900 * 1024) { setMsg(`Ready (${Math.round(f.size / 1024)} KB).`); return; }
    setMsg("Making the image smaller...");
    try {
      const bmp = await createImageBitmap(f); let w = Math.min(1400, bmp.width), q = 0.85, blob: Blob | null = null;
      for (let i = 0; i < 6 && (!blob || blob.size > 900 * 1024); i++) { const h = Math.round((bmp.height * w) / bmp.width); const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h); blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q)); q -= 0.1; w = Math.round(w * 0.85); }
      if (!blob || blob.size > 1000 * 1024) { setMsg("This image is too large. Choose a smaller one."); el.value = ""; return; }
      const dt = new DataTransfer(); dt.items.add(new File([blob], "ad.jpg", { type: "image/jpeg" })); el.files = dt.files; setMsg(`Resized automatically (${Math.round(blob.size / 1024)} KB).`);
    } catch { setMsg("Could not read that image. Try another one."); el.value = ""; }
  }
  return (<><input ref={ref} name={name} type="file" accept="image/jpeg,image/png,image/webp" onChange={onChange} className="input" />{msg && <p className="mt-1 text-xs text-muted" role="status">{msg}</p>}</>);
}
