import type { ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  BookOpenCheck,
  Braces,
  CircleDot,
  GitBranch,
  GitFork,
  Hexagon,
  ListTree,
  LogOut,
  ScanSearch,
  Sparkles,
  UserCheck,
  Workflow,
} from "lucide-react";

import { useOptionalAuthContext } from "@/components/flaglens/auth-context";
import { useProjectContext } from "@/components/flaglens/project-context";
import { Button } from "@/components/ui/button";
import {
  useExplanationsQuery,
  useFlagsQuery,
  useGeneratedTestsQuery,
  useGraphQuery,
  useHealthQuery,
  useResultsQuery,
  useRisksQuery,
} from "@/hooks/use-flaglens";
import { getApiBaseUrl } from "@/lib/flaglens-api";
import { cn } from "@/lib/utils";

const navGroups = [
  {
    heading: "Static analysis",
    items: [
      { label: "Analysis summary", to: "/", icon: ScanSearch },
      { label: "Feature discovery", to: "/flags", icon: Braces },
      { label: "Dependency graph", to: "/graph", icon: GitBranch },
      { label: "Risk Intelligence", to: "/risks", icon: ListTree },
      { label: "Explanation", to: "/explain", icon: Sparkles },
    ],
  },
  {
    heading: "Verification & pipeline",
    items: [
      { label: "Test generation", to: "/tests", icon: BookOpenCheck },
      { label: "Verification", to: "/results", icon: CircleDot },
      { label: "Analysis pipeline", to: "/pipeline", icon: Workflow },
    ],
  },
] as const;

function NavItems({ mobile = false }: { mobile?: boolean }) {
  const pathname = useLocation({ select: (location) => location.pathname });

  if (mobile) {
    return (
      <div className="flex shrink-0 items-center gap-1">
        {navGroups.flatMap((group) =>
          group.items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-sm px-3 py-2 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon
                  className={cn("size-4 shrink-0", active && "text-primary")}
                  aria-hidden="true"
                />
                {item.label}
              </Link>
            );
          }),
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {navGroups.map((group) => (
        <div key={group.heading}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {group.heading}
          </p>
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "mb-1 flex items-center gap-3 whitespace-nowrap rounded-sm px-3 py-2 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon
                  className={cn("size-4 shrink-0", active && "text-primary")}
                  aria-hidden="true"
                />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const auth = useOptionalAuthContext();
  const {
    selectedProjectId,
    selectedProject,
    projects,
    setSelectedProjectId,
    hasSelectedProject,
    isSampleProject,
    isUploadedProject,
  } = useProjectContext();
  const healthQuery = useHealthQuery();
  const flagsQuery = useFlagsQuery();
  const graphQuery = useGraphQuery();
  const risksQuery = useRisksQuery();
  const generatedTestsQuery = useGeneratedTestsQuery();
  const resultsQuery = useResultsQuery();
  const explanationsQuery = useExplanationsQuery();

  const totalStages = isUploadedProject ? 4 : 6;
  const completedStages = !hasSelectedProject
    ? 0
    : isUploadedProject
      ? [
          Boolean(flagsQuery.data),
          Boolean(graphQuery.data && graphQuery.data.nodes.length > 0),
          Boolean(risksQuery.data),
          Boolean(explanationsQuery.data),
        ].filter(Boolean).length
      : [
          Boolean(flagsQuery.data && flagsQuery.data.total > 0),
          Boolean(graphQuery.data && graphQuery.data.nodes.length > 0),
          Boolean(risksQuery.data && risksQuery.data.risks.length > 0),
          Boolean(generatedTestsQuery.data || resultsQuery.data?.summary),
          Boolean(resultsQuery.data?.summary),
          Boolean(explanationsQuery.data && explanationsQuery.data.total_explanations > 0),
        ].filter(Boolean).length;

  const isHealthy = healthQuery.data?.status === "ok";
  const isCheckingHealth = healthQuery.isLoading;

  const statusDotClass = isHealthy
    ? "bg-success"
    : isCheckingHealth
      ? "bg-warning animate-pulse"
      : "bg-danger";
  const statusLabel = isHealthy
    ? "Backend connected"
    : isCheckingHealth
      ? "Checking backend..."
      : "Backend unreachable";

  const activeProjectName = !hasSelectedProject
    ? "No project selected"
    : (selectedProject?.project_name ??
      (isSampleProject ? "Sample E-Commerce App" : selectedProjectId));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-sidebar px-3 py-5 lg:flex">
        <Link to="/" className="mb-8 flex items-center gap-3 px-3" aria-label="FlagLens overview">
          <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Hexagon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-sidebar-foreground">FlagLens</span>
            <span className="block text-[10px] text-muted-foreground">CODE ANALYSIS PIPELINE</span>
          </span>
        </Link>
        <nav className="flex-1" aria-label="Main navigation">
          <NavItems />
        </nav>
        <div className="border-t border-border px-3 pt-4 space-y-2.5">
          {auth?.user ? (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                <UserCheck className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate">{auth.user.username}</span>
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                onClick={() => void auth.logout()}
                aria-label="Sign out"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          ) : null}
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className={cn("size-2 rounded-full", statusDotClass)} />
            <span>{statusLabel}</span>
          </div>
          <p
            className="truncate font-mono text-[10px] text-muted-foreground"
            title={getApiBaseUrl()}
          >
            {getApiBaseUrl()}
          </p>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <GitFork className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="font-medium text-foreground">FlagLens</span>
            <span className="text-border">/</span>
            {projects.length > 0 ? (
              <select
                value={selectedProjectId ?? ""}
                onChange={(event) => setSelectedProjectId(event.target.value || null)}
                aria-label="Active workspace"
                className="max-w-[240px] truncate rounded-sm border border-border bg-card px-2 py-1 text-xs font-medium text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
              >
                <option value="">No project selected</option>
                {projects.map((project) => (
                  <option key={project.project_id} value={project.project_id}>
                    {project.project_name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate font-medium text-foreground">{activeProjectName}</span>
            )}
            {isUploadedProject ? (
              <span className="hidden rounded-sm border border-primary/35 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] text-primary sm:inline">
                Static Only
              </span>
            ) : isSampleProject ? (
              <span className="hidden rounded-sm border border-success/35 bg-success/10 px-1.5 py-0.5 font-mono text-[10px] text-success sm:inline">
                Sample Demo
              </span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
            <span className={cn("size-1.5 rounded-full", statusDotClass)} />
            {hasSelectedProject ? (
              <>
                <span className="hidden sm:inline">Analysis stages</span>
                <span>
                  {completedStages} / {totalStages} complete
                </span>
              </>
            ) : (
              <span>No active workspace</span>
            )}
            {auth?.user ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px] lg:hidden"
                onClick={() => void auth.logout()}
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                Sign out
              </Button>
            ) : null}
          </div>
        </header>

        <div className="border-b border-border px-3 py-2 lg:hidden">
          <nav className="flex gap-1 overflow-x-auto pb-1" aria-label="Main navigation">
            <NavItems mobile />
          </nav>
        </div>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
