import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Braces, FileCode2, Search } from "lucide-react";

import { AnalysisActionButtons } from "@/components/flaglens/analysis-actions";
import { AppShell } from "@/components/flaglens/app-shell";
import { AsyncJobStatusPanel } from "@/components/flaglens/async-job-panel";
import { useProjectContext } from "@/components/flaglens/project-context";
import {
  EmptyPanel,
  ErrorPanel,
  LoadingPanel,
  NoProjectSelectedPanel,
} from "@/components/flaglens/state-panels";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAsyncAnalysisJob } from "@/hooks/use-async-analysis-job";
import { useAnalyzeMutation, useFlagsQuery } from "@/hooks/use-flaglens";

export const Route = createFileRoute("/flags")({
  head: () => ({
    meta: [
      { title: "Feature discovery · FlagLens" },
      {
        name: "description",
        content:
          "Inspect live feature flags, entry functions, line numbers, and source files discovered by GET /flags.",
      },
      { property: "og:title", content: "Feature discovery · FlagLens" },
      {
        property: "og:description",
        content:
          "Inspect live feature flags, entry functions, line numbers, and source files discovered by GET /flags.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FeatureDiscoveryPage,
});

function FeatureDiscoveryPage() {
  const [query, setQuery] = useState("");
  const { selectedProjectId, selectedProject, hasSelectedProject, selectSampleProject } =
    useProjectContext();
  const flagsQuery = useFlagsQuery();
  const analyzeMutation = useAnalyzeMutation();
  const asyncJob = useAsyncAnalysisJob();

  useEffect(() => {
    setQuery("");
  }, [selectedProjectId]);

  const flagsData = hasSelectedProject ? flagsQuery.data : null;
  const usages = flagsData?.usages ?? [];
  const totalFlags = flagsData?.total ?? 0;
  const warnings = flagsData?.warnings ?? [];
  const unsupportedPatterns = flagsData?.unsupported_patterns ?? [];
  const normalizedQuery = query.trim().toLowerCase();

  const filteredUsages = usages.filter((usage) =>
    `${usage.flag_name} ${usage.file_name} ${usage.function_name}`
      .toLowerCase()
      .includes(normalizedQuery),
  );

  return (
    <AppShell>
      <PageHeading
        eyebrow={`Stage 1 / feature discovery · ${selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}`}
        title="Discovered source artifacts"
        description="Feature flags statically discovered from AST feature-flag checks and mapped to source files, functions, and line numbers."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AnalysisActionButtons
              selectedProjectId={selectedProjectId}
              analyzeMutation={analyzeMutation}
              asyncJob={asyncJob}
            />
            <Button asChild size="sm" variant="outline">
              <Link to="/graph">
                <Braces />
                View dependency graph
              </Link>
            </Button>
          </div>
        }
      />

      {hasSelectedProject ? (
        <AsyncJobStatusPanel
          controller={asyncJob}
          projectName={selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}
          onRetry={() => {
            if (selectedProjectId) {
              void asyncJob.startAsyncAnalysis(selectedProjectId);
            }
          }}
        />
      ) : null}

      {analyzeMutation.isError && hasSelectedProject ? (
        <div className="mb-4">
          <ErrorPanel
            title="Project analysis failed"
            error={analyzeMutation.error}
            onRetry={() => {
              if (selectedProjectId) {
                analyzeMutation.mutate({ projectId: selectedProjectId });
              }
            }}
            isRetrying={analyzeMutation.isPending}
          />
        </div>
      ) : null}

      {!hasSelectedProject ? (
        <NoProjectSelectedPanel showWorkspaceLink onLoadSample={selectSampleProject} />
      ) : flagsQuery.isLoading ? (
        <LoadingPanel title="Fetching discovered feature flags from GET /flags..." rows={4} />
      ) : flagsQuery.isError ? (
        <ErrorPanel
          title="Unable to load discovered flags"
          error={flagsQuery.error}
          onRetry={() => void flagsQuery.refetch()}
          isRetrying={flagsQuery.isFetching}
        />
      ) : !flagsData ? (
        <EmptyPanel
          title="Project not analyzed yet"
          description="Run Analyze Project or Analyze Async to scan the selected Python project for feature flag checks."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <AnalysisActionButtons
                selectedProjectId={selectedProjectId}
                analyzeMutation={analyzeMutation}
                asyncJob={asyncJob}
                syncVariant="default"
              />
            </div>
          }
        />
      ) : (
        <>
          {warnings.length > 0 ? (
            <Panel className="mb-4 border-warning/35 bg-warning/5 p-4">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                <div className="space-y-1">
                  {warnings.map((warning, idx) => (
                    <p key={idx} className="text-foreground">
                      {warning}
                    </p>
                  ))}
                  {unsupportedPatterns.length > 0 ? (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 font-mono text-[11px] text-muted-foreground">
                      {unsupportedPatterns.map((item, idx) => (
                        <li key={idx}>{item.summary}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            </Panel>
          ) : null}

          {usages.length === 0 ? (
            <EmptyPanel
              tone="warning"
              title="No supported feature flags discovered"
              description="FlagLens statically recognizes is_enabled(FLAG_NAME), is_enabled('FLAG_NAME'), is_enabled(flags.FLAG_NAME), and flag aliases. No matching checks were found in this project."
            />
          ) : (
            <Panel className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border p-4 sm:p-5">
                <SectionHeading
                  title="Feature declarations"
                  detail={`${filteredUsages.length} usage site(s) across ${totalFlags} unique flag(s)`}
                />
                <label className="relative w-full sm:max-w-xs">
                  <Search
                    className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search flags or source"
                    aria-label="Search discovered flags"
                    className="h-9 pl-9 text-xs"
                  />
                </label>
              </div>
              <div className="divide-y divide-border">
                {filteredUsages.map((usage, index) => (
                  <div
                    className="grid gap-4 px-4 py-4 sm:grid-cols-[48px_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.8fr)] sm:items-center sm:px-5"
                    key={`${usage.flag_name}:${usage.file_name}:${usage.function_name}:${usage.line_number ?? index}`}
                  >
                    <span className="flex size-9 items-center justify-center rounded-sm border border-border bg-muted/40 font-mono text-[10px] text-muted-foreground">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                        Feature flag
                      </p>
                      <code className="mt-1 block break-words font-mono text-xs font-semibold text-foreground">
                        {usage.flag_name}
                      </code>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                        Entry function
                      </p>
                      <p className="mt-1 break-words font-mono text-xs text-primary">
                        {usage.function_name}()
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                        Source location
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 break-words font-mono text-xs text-foreground">
                        <FileCode2 className="size-3.5 shrink-0 text-muted-foreground" />
                        {usage.file_name}
                        {usage.line_number ? `:${usage.line_number}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
                {filteredUsages.length === 0 ? (
                  <p className="px-5 py-12 text-center text-sm text-muted-foreground">
                    No discovered flags or source files match “{query}”.
                  </p>
                ) : null}
              </div>
            </Panel>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground">
            <span>Discovery complete · {totalFlags} unique flags from GET /flags</span>
            <Link to="/graph" className="inline-flex items-center gap-1.5 font-medium text-primary">
              Continue to dependency analysis <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </>
      )}
    </AppShell>
  );
}
