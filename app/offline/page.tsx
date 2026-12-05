import type { Metadata } from "next";
export const metadata: Metadata = { title: "You are offline", robots: { index: false, follow: false } };
export default function Offline() {
  return (<div className="wrap py-20 text-center"><p className="text-5xl" aria-hidden>📡</p><h1 className="mt-4 text-3xl">You are offline</h1><p className="mx-auto mt-3 max-w-md text-muted">Kivora needs an internet connection to show jobs, services and courses. Check your connection, then try again.</p><a href="/" className="btn btn-primary mt-6">Try again</a></div>);
}
