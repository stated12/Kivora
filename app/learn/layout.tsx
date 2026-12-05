import Link from "next/link";
export default function Layout({ children }: { children: React.ReactNode }) {
  const tabs: [string, string][] = [["/learn", "Learn & Earn"], ["/learn/courses", "Courses"], ["/learn/mentors", "Mentors"], ["/learn/projects", "Freelance projects"], ["/learn/business", "Start a business"], ["/learn/me", "My learning"]];
  return (<><div className="border-b border-line bg-soft"><nav className="wrap flex gap-2 overflow-x-auto py-2 text-sm font-bold">{tabs.map(([h, l]) => <Link key={h} href={h} className="chip whitespace-nowrap !px-4 !py-2 hover:bg-brand hover:text-white">{l}</Link>)}</nav></div>{children}</>);
}
