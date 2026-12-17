import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  FileCode2,
  GitBranch,
  ListTree,
  Loader2,
  Play,
  ShieldAlert,
} from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/flaglens/state-panels";
import { MetricTile, PageHeading, Panel, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { WorkflowVisualization } from "@/components/flaglens/workflow-visualization";
import { Button } from "@/components/ui/button";
import {
  useAnalyzeMutation,
  useFlagsQuery,
  useGraphQuery,
  useResultsQuery,
  useRisksQuery,
} from "@/hooks/use-flaglens";
import { getErrorMessage } from "@/lib/flaglens-api";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Analysis summary · FlagLens" },
      {
        name: "description",
        content:
          "Live FlagLens dashboard showing discovered feature flags, dependency graph metrics, risk findings, and verification results.",
      },
      { property: "og:title", content: "Analysis summary · FlagLens" },
      {
        property: "og:description",
        content:
          "Live FlagLens dashboard showing discovered feature flags, dependency graph metrics, risk findings, and verification results.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnalysisSummaryPage,
});

function AnalysisSummaryPage() {
  const flagsQuery = useFlagsQuery();
  const graphQuery = useGraphQuery();
  const risksQuery = useRisksQuery();
  const resultsQuery = useResultsQuery();
  const analyzeMutation = useAnalyzeMutation();

  const isLoading = flagsQuery.isLoading || graphQuery.isLoading || risksQuery.isLoading;
  const primaryError = flagsQuery.error ?? graphQuery.error ?? risksQuery.error;

  const flagsData = flagsQuery.data;
  const graphData = graphQuery.data;
  const risksData = risksQuery.data;
  const resultsData = resultsQuery.data;

  const functionCount = graphData
    ? graphData.nodes.filter((node) => node.kind === "function").length
    : 0;
  const fileCount = graphData
    ? graphData.nodes.filter((node) => node.kind === "file").length
    : 0;

  const sharedVariables = graphData?.shared_variables ?? [];
  const primarySharedVar =
    sharedVariables.find((variable) => variable.name === "payment_token") ?? sharedVariables[0];
  const otherSharedVars = sharedVariables.filter(
    (variable) => variable.name !== primarySharedVar?.name,
  );

  const highestRisk = risksData?.risks[0];

  const metrics = [
    {
      label: "Feature flags discovered",
      value: flagsData?.total ?? 0,
      detail: "Source-level flag declarations",
      icon: FileCode2,
      tone: "primary" as const,
    },
    {
      label: "Functions discovered",
      value: functionCount,
      detail: "Function nodes in dependency graph",
      icon: ListTree,
      tone: "primary" as const,
    },
    {
      label: "Files analyzed",
      value: fileCount,
      detail: "Sample application source files",
      icon: FileCode2,
      tone: "primary" as const,
    },
    {
      label: "Graph nodes",
      value: graphData?.nodes.length ?? 0,
      detail: "Feature, function, and file nodes",
      icon: GitBranch,
      tone: "primary" as const,
    },
    {
      label: "Graph relationships",
      value: graphData?.edges.length ?? 0,
      detail: "Calls, checks, and file edges",
      icon: GitBranch,
      tone: "primary" as const,
    },
  ];

  const refetchAll = () => {
    void flagsQuery.refetch();
    void graphQuery.refetch();
    void risksQuery.refetch();
    void resultsQuery.refetch();
  };

  return (
    <AppShell>
      <PageHeading
        eyebrow="Source code / analysis pipeline"
        title="Analysis summary"
        description="Live feature flag discovery, dependency analysis, risk scoring, and test verification powered by the FlagLens FastAPI backend."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => analyzeMutation.mutate(undefined)}
              disabled={analyzeMutation.isPending}
            >
              {analyzeMutation.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Play />
              )}
              {analyzeMutation.isPending ? "Analyzing..." : "Analyze Project"}
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/flags">
                View Flags <ArrowRight />
              </Link>
            </Button>
          </div>
        }
      />

      {analyzeMutation.isError ? (
        <div className="mb-4">
          <ErrorPanel
            title="Project analysis failed"
            error={analyzeMutation.error}
            onRetry={() => analyzeMutation.mutate(undefined)}
            isRetrying={analyzeMutation.isPending}
          />
        </div>
      ) : null}

      {analyzeMutation.isSuccess ? (
        <Panel className="mb-4 border-success/30 bg-success/5 px-4 py-3 text-xs text-foreground">
          <span className="font-semibold text-success">Analysis complete:</span>{" "}
          {analyzeMutation.data.flags_discovered} flags discovered,{" "}
          {analyzeMutation.data.graph.nodes} graph nodes, {analyzeMutation.data.graph.edges}{" "}
          edges, {analyzeMutation.data.risks.high} high-risk interaction(s).
        </Panel>
      ) : null}

      {isLoading ? (
        <LoadingPanel title="Loading live FlagLens analysis metrics..." rows={4} />
      ) : primaryError ? (
        <ErrorPanel
          title="Unable to load dashboard metrics"
          error={primaryError}
          onRetry={refetchAll}
          isRetrying={flagsQuery.isFetching || graphQuery.isFetching || risksQuery.isFetching}
        />
      ) : !flagsData && !graphData ? (
        <EmptyPanel
          title="No project analysis available"
          description="Run POST /analyze to scan the sample application, build the dependency graph, and score interaction risks."
          action={
            <Button
              type="button"
              size="sm"
              onClick={() => analyzeMutation.mutate(undefined)}
              disabled={analyzeMutation.isPending}
            >
              <Play />
              Analyze Project
            </Button>
          }
        />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {metrics.map((metric) => (
              <MetricTile key={metric.label} {...metric} />
            ))}
          </div>

          <div className="mb-5">
            <WorkflowVisualization variant="dashboard" />
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
            <Panel className="p-5 sm:p-6">
              <SectionHeading
                title="Discovered source artifacts"
                detail={`${flagsData?.total ?? 0} flags from GET /flags`}
                action={
                  <Button asChild size="sm" variant="outline">
                    <Link to="/flags">
                      View discovery <ArrowRight />
                    </Link>
                  </Button>
                }
              />
              {flagsData && flagsData.usages.length > 0 ? (
                <div className="divide-y divide-border">
                  {flagsData.usages.map((usage) => (
                    <div
                      key={`${usage.flag_name}:${usage.file_name}:${usage.function_name}`}
                      className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] sm:items-center"
                    >
                      <code className="font-mono text-xs font-semibold text-foreground">
                        {usage.flag_name}
                      </code>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {usage.function_name}() <span className="text-border">·</span>{" "}
                        {usage.file_name}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No flag usages discovered.</p>
              )}
            </Panel>

            <Panel className="p-5 sm:p-6">
              <SectionHeading
                title="Shared variables detected"
                detail={`${sharedVariables.length} shared symbols from GET /graph`}
              />
              {primarySharedVar ? (
                <div className="mb-4 flex items-start gap-3 border border-primary/25 bg-primary/5 p-3">
                  <span className="mt-0.5 size-2 rounded-full bg-primary" />
                  <div className="min-w-0">
                    <code className="font-mono text-xs font-semibold text-foreground">
                      {primarySharedVar.name}
                    </code>
                    <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                      Shared across {primarySharedVar.functions.length} functions in the analyzed
                      codebase.
                    </p>
                    <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                      {primarySharedVar.functions
                        .map((fn) => `${fn.name}() (${fn.file})`)
                        .join(" ↔ ")}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mb-4 text-xs text-muted-foreground">
                  No shared variables detected in the dependency graph.
                </p>
              )}

              {otherSharedVars.length > 0 ? (
                <div
                  className="flex flex-wrap gap-2"
                  aria-label="Other discovered shared variables"
                >
                  {otherSharedVars.map((variable) => (
                    <span
                      className="rounded-sm border border-border px-2 py-1 font-mono text-[10px] text-muted-foreground"
                      key={variable.name}
                    >
                      {variable.name}
                    </span>
                  ))}
                </div>
              ) : null}

              <Button asChild variant="ghost" size="sm" className="mt-4 -ml-3 text-primary">
                <Link to="/graph">
                  Inspect dependency graph <ArrowRight />
                </Link>
              </Button>
            </Panel>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Panel className="p-5 sm:p-6">
              <SectionHeading
                title="Live risk summary"
                detail={
                  risksData
                    ? `${risksData.total_pairs_analyzed} flag pairs evaluated`
                    : "Risk report pending"
                }
                action={
                  <Button asChild size="sm" variant="outline">
                    <Link to="/risks">
                      Risk Intelligence <ArrowRight />
                    </Link>
                  </Button>
                }
              />
              {highestRisk ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-background p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="size-4 text-danger" aria-hidden="true" />
                      <code className="font-mono text-xs font-semibold text-foreground">
                        {highestRisk.flags.join(" + ")}
                      </code>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Score {highestRisk.risk_score}/100 ·{" "}
                      {highestRisk.reachable_exceptions[0] ?? "Top evaluated pair"}
                    </p>
                  </div>
                  <StatusPill
                    status={
                      highestRisk.risk_level === "HIGH"
                        ? "High risk"
                        : highestRisk.risk_level === "MEDIUM"
                          ? "Potential risk"
                          : "Safe"
                    }
                  />
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No risk results loaded yet. Run analysis to score pairs.
                </p>
              )}
            </Panel>

            <Panel className="p-5 sm:p-6">
              <SectionHeading
                title="Live verification status"
                detail={
                  resultsData
                    ? `Last run ${resultsData.executed_at}`
                    : "No verification run recorded yet"
                }
                action={
                  <Button asChild size="sm" variant="outline">
                    <Link to="/results">
                      View verification <ArrowRight />
                    </Link>
                  </Button>
                }
              />
              {resultsQuery.isError ? (
                <p className="text-xs text-danger">{getErrorMessage(resultsQuery.error)}</p>
              ) : resultsData ? (
                <div className="grid grid-cols-3 gap-3">
                  <div className="border border-border bg-background p-3">
                    <p className="text-[10px] text-muted-foreground">Baseline passed</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-success">
                      {resultsData.summary.passed}
                    </p>
                  </div>
                  <div className="border border-border bg-background p-3">
                    <p className="text-[10px] text-muted-foreground">Confirmed failures</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-danger">
                      {resultsData.summary.confirmed_failures}
                    </p>
                  </div>
                  <div className="border border-border bg-background p-3">
                    <p className="text-[10px] text-muted-foreground">Total tests</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-foreground">
                      {resultsData.summary.total}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Generate and execute tests to verify interaction failures against the sample app.
                </p>
              )}
            </Panel>
          </div>
        </>
      )}
    </AppShell>
  );
}
