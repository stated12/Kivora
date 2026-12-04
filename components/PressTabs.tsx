import Link from "next/link";
export default function PressTabs() { return <div className="mt-3 flex flex-wrap gap-2 text-sm font-bold"><Link href="/admin/press" className="chip !px-4 !py-2">Review and sales</Link><Link href="/admin/press/plans" className="chip !px-4 !py-2">Plans and benefits</Link><Link href="/admin/press/coupons" className="chip !px-4 !py-2">Coupons</Link></div>; }
