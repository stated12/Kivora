import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { myProvider } from "@/lib/learn";
import CourseFields from "@/components/CourseFields";
import { redirect } from "next/navigation";
import { saveCourse } from "../../actions";
import Flash from "@/components/Flash";
import Submit from "@/components/Pending";
export const metadata = { title: "New course", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams; const me = await requireUser("/learn/provider/new"); const p = await myProvider(me.id); if (!p || p.status !== "approved") redirect("/learn/provider"); const { data: cats } = await db().from("le_categories").select("slug,name").eq("active", true).order("sort");
  return (<div className="wrap max-w-2xl py-8"><h1 className="text-3xl">New course</h1><div className="mt-2"><Flash err={sp.e} /></div><form action={saveCourse} className="card mt-4 space-y-3 p-4"><CourseFields cats={cats || []} /><Submit className="btn btn-primary w-full">Create course</Submit></form></div>);
}
