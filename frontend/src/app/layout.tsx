import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import { LanguageProvider } from "@/lib/language";
import "./globals.css";

export const metadata: Metadata = {
  title: "YOUTHO — Friendly AI Career Guide & Mentor Finder",
  description:
    "Find your best career path in 3 simple steps, learn from real professionals on LinkedIn & other platforms, and track your growth.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f8fcf8] text-slate-900 antialiased">
        <LanguageProvider>
          <Navbar />
          <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        </LanguageProvider>
      </body>
    </html>
  );
}
