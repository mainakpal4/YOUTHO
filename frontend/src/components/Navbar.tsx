"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Compass, FileText, Globe, LayoutDashboard, LogOut, Sparkles, Users } from "lucide-react";
import { SUPPORTED_LANGUAGES, useLanguage } from "@/lib/language";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { language, setLanguageCode, t } = useLanguage();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const navItems = [
    { href: "/assessment", label: t.careerFinder, icon: Compass },
    { href: "/network", label: t.mentorsPeers, icon: Users },
    { href: "/documents", label: t.documents, icon: FileText },
    { href: "/dashboard", label: t.progress, icon: LayoutDashboard },
  ];

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function handleSignOut() {
    const supabase = getSupabase();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/auth");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-amber-300 text-slate-950 shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-lg">YOUTHO</span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-100 text-emerald-900 shadow-sm ring-1 ring-emerald-200"
                    : "text-slate-600 hover:bg-amber-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 text-emerald-600" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5">
            <Globe className="h-3.5 w-3.5 text-emerald-700" />
            <select
              aria-label="Select Language"
              value={language.code}
              onChange={(e) => setLanguageCode(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 outline-none"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          {userEmail ? (
            <>
              <span className="hidden text-xs font-medium text-slate-500 xl:inline">{userEmail}</span>
              <button
                onClick={handleSignOut}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-amber-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm transition hover:from-emerald-400 hover:to-amber-300"
            >
              {isSupabaseConfigured ? "Sign in" : "Account"}
            </Link>
          )}
        </div>
      </div>

      {/* Mobile quick navigation */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-emerald-100 bg-white/95 px-4 py-2 lg:hidden">
        {navItems.map(({ href, label }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold ${
                active ? "bg-emerald-100 text-emerald-900" : "text-slate-600 hover:bg-amber-50"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}
