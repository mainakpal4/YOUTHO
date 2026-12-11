"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Compass, FileText, LayoutDashboard, LogOut, Sparkles, Users } from "lucide-react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

const NAV_ITEMS = [
  { href: "/assessment", label: "Career Assessment", icon: Compass },
  { href: "/network", label: "Peers & Mentors", icon: Users },
  { href: "/documents", label: "Document Bank", icon: FileText },
  { href: "/dashboard", label: "Progress", icon: LayoutDashboard },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);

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
    <header className="sticky top-0 z-40 border-b border-emerald-900/50 bg-[#090d0b]/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-lg">YOUTHO</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          {userEmail ? (
            <>
              <span className="hidden text-xs text-slate-400 sm:inline">{userEmail}</span>
              <button
                onClick={handleSignOut}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              {isSupabaseConfigured ? "Sign in" : "Account"}
            </Link>
          )}
        </div>
      </div>

      {/* Mobile quick navigation */}
      <div className="flex gap-1 overflow-x-auto border-t border-emerald-950/60 px-4 py-2 md:hidden">
        {NAV_ITEMS.map(({ href, label }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                active ? "bg-emerald-500/20 text-emerald-300" : "text-slate-400"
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
