"use client";
import { useFormStatus } from "react-dom";
/** Submit button that disables itself while the server action runs, so a slow phone connection cannot double-submit. */
export default function Submit({ children, className = "btn btn-primary", pending = "Please wait..." }: { children: React.ReactNode; className?: string; pending?: string }) {
  const { pending: p } = useFormStatus();
  return <button disabled={p} className={className}>{p ? pending : children}</button>;
}
