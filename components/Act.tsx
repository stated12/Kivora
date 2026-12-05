/** One-button form with hidden fields. Each button is its own form on purpose: a shared form with name/value buttons dropped the action on some phones. */
export default function Act({ action, fields, label, className = "btn btn-line btn-sm", note }: { action: (fd: FormData) => void | Promise<void>; fields: Record<string, string>; label: string; className?: string; note?: boolean }) {
  return (<form action={action} className="inline-flex items-center gap-1">{Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}{note && <input name="note" placeholder="Reason" maxLength={300} className="input !w-40 !py-1 text-xs" />}<button className={className}>{label}</button></form>);
}
