"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Kanban, LogOut, Settings } from "lucide-react";
import { logout } from "@/actions/auth";
import { cn, initials } from "@/lib/utils";

const NAV = [
  { href: "/crm", label: "CRM", icon: Kanban },
  { href: "/parametres", label: "Paramètres", icon: Settings },
];

export function Sidebar({ workspaceName, userName, userEmail }: { workspaceName: string; userName: string; userEmail: string }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r bg-card">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
          <svg viewBox="0 0 32 32" className="h-4.5 w-4.5" aria-hidden>
            <path d="M9 10h14M11 16h10M13 22h6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </span>
        <span className="truncate font-semibold" title={workspaceName}>
          {workspaceName}
        </span>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-2.5 border-t px-4 py-4">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold text-muted-foreground">
          {initials([userName])}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{userName}</p>
          <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Se déconnecter"
            aria-label="Se déconnecter"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}
