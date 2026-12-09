import type { ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import {
  Activity,
  BookOpenCheck,
  Boxes,
  CircleDot,
  GitBranch,
  GitFork,
  Hexagon,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";

const navigation = [
  { group: "Workspace", label: "Overview", to: "/", icon: Activity },
  { group: "Workspace", label: "Feature flags", to: "/flags", icon: Boxes },
  { group: "Workspace", label: "Dependency map", to: "/graph", icon: GitBranch },
  { group: "Analysis", label: "Risk findings", to: "/risks", icon: ShieldAlert },
  { group: "Analysis", label: "Test scenarios", to: "/tests", icon: BookOpenCheck },
  { group: "Analysis", label: "Verification log", to: "/results", icon: CircleDot },
  { group: "Analysis", label: "Explainability", to: "/explain", icon: Sparkles },
] as const;

function NavItems({ mobile = false }: { mobile?: boolean }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const groups = mobile ? ["All"] : ["Workspace", "Analysis"];

  return (
    <>
      {groups.map((group) => (
        <div className={mobile ? "flex shrink-0 items-center gap-1" : "mb-6"} key={group}>
          {!mobile ? <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{group}</p> : null}
          {navigation.filter((item) => mobile || item.group === group).map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 whitespace-nowrap rounded-sm px-3 py-2 text-xs font-medium transition-colors",
                  mobile ? "shrink-0" : "mb-1",
                  active ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon className={cn("size-4 shrink-0", active && "text-primary")} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-sidebar px-3 py-5 lg:flex">
        <Link to="/" className="mb-8 flex items-center gap-3 px-3" aria-label="FlagLens overview">
          <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground"><Hexagon className="size-5" aria-hidden="true" /></span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-sidebar-foreground">FlagLens</span>
            <span className="block text-[10px] text-muted-foreground">FLAG INTERACTION ANALYSIS</span>
          </span>
        </Link>
        <nav className="flex-1" aria-label="Main navigation">
          <NavItems />
        </nav>
        <div className="border-t border-border px-3 pt-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><span className="size-2 rounded-full bg-success" />Analysis pipeline online</div>
          <p className="mt-3 text-[10px] leading-5 text-muted-foreground">Discover risky feature interactions before release.</p>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <GitFork className="size-3.5 text-primary" aria-hidden="true" />
            <span className="font-medium text-foreground">acme / checkout-platform</span>
            <span className="text-border">/</span>
            <span>main</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-success" />
            <span className="hidden sm:inline">Last analysis</span>
            <span>09:42 UTC</span>
          </div>
        </header>

        <div className="border-b border-border px-3 py-2 lg:hidden">
          <nav className="flex gap-1 overflow-x-auto pb-1" aria-label="Main navigation"><NavItems mobile /></nav>
        </div>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}