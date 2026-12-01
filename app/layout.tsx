import type { Metadata, Viewport } from "next";
import { Sora, Plus_Jakarta_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { SITE_URL } from "@/lib/env";
const sora = Sora({ subsets: ["latin"], variable: "--font-sora", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL), title: { default: "Kivora: Right Work. Right People. Real Outcomes.", template: "%s | Kivora" },
  description: "A recruitment marketplace that matches people to jobs they can realistically take: real workplace, real commute, explained matches, and tracked hiring outcomes. Free for candidates.",
  manifest: "/manifest.webmanifest", openGraph: { type: "website", siteName: "Kivora", title: "Kivora: Right Work. Right People. Real Outcomes.", description: "Location-first recruitment for candidates, employers and agencies." },
  appleWebApp: { capable: true, title: "Kivora", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#0e2441", width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en" className={`${sora.variable} ${jakarta.variable}`}><body><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-2">Skip to content</a><Header /><main id="main" className="min-h-[70vh]">{children}</main><Footer /><Analytics /></body></html>);
}
