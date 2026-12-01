export default function Flash({ err, ok }: { err?: string; ok?: string }) {
  if (err) return <p role="alert" className="notice notice-bad">{err}</p>;
  if (ok) return <p role="status" className="notice notice-ok">{ok === "1" ? "Saved." : ok}</p>;
  return null;
}
