"use client";
/** "Select all shown" checkbox for the admin bulk forms. Checkboxes elsewhere on the page join the bulk form through the form="bulk" attribute. */
export default function BulkSelect({ formId = "bulk", name = "ids" }: { formId?: string; name?: string }) {
  return <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" className="h-5 w-5" onChange={(e) => document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name=${name}][form=${formId}]:not(:disabled)`).forEach((c) => (c.checked = e.target.checked))} /> Select all shown</label>;
}
