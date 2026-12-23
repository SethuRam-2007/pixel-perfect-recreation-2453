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
import { AsyncJobStatusPanel } from "@/components/flaglens/async-job-panel";
import { useProjectContext } from "@/components/flaglens/project-context";
import { ProjectUploadPanel } from "@/components/flaglens/project-upload-panel";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/flaglens/state-panels";
import {
  MetricTile,
  PageHeading,
  Panel,
  SectionHeading,
  StatusPill,
} from "@/components/flaglens/visuals";
import { WorkflowVisualization } from "@/components/flaglens/workflow-visualization";
import { Button } from "@/components/ui/button";
import {
  useAnalysisSummaryQuery,
  useAnalyzeMutation,
  useFlagsQuery,
  useGraphQuery,
  useResultsQuery,
  useRisksQuery,
} from "@/hooks/use-flaglens";
import { useAsyncAnalysisJob } from "@/hooks/use-async-analysis-job";
import { getErrorMessage } from "@/lib/flaglens-api";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Analysis summary · FlagLens" },
      {
        name: "description",
        content:
          "Upload Python projects and inspect live feature flag discovery, dependency graphs, and risk scores.",
      },
      { property: "og:title", content: "Analysis summary · FlagLens" },
      {
        property: "og:description",
        content:
          "Upload Python projects and inspect live feature flag discovery, dependency graphs, and risk scores.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnalysisSummaryPage,
});

function AnalysisSummaryPage() {
  const { selectedProjectId, selectedProject, isUploadedProject } = useProjectContext();
  const flagsQuery = useFlagsQuery();
  const graphQuery = useGraphQuery();
  const risksQuery = useRisksQuery();
  const resultsQuery = useResultsQuery();
  const analysisSummaryQuery = useAnalysisSummaryQuery();
  const analyzeMutation = useAnalyzeMutation();
  const asyncJob = useAsyncAnalysisJob();

  const isLoading = flagsQuery.isLoading || graphQuery.isLoading || risksQuery.isLoading;
  const primaryError = flagsQuery.error ?? graphQuery.error ?? risksQuery.error;

  const flagsData = flagsQuery.data;
  const graphData = graphQuery.data;
  const risksData = risksQuery.data;
  const resultsData = resultsQuery.data;
  const summaryData = asyncJob.result ?? analysisSummaryQuery.data ?? analyzeMutation.data ?? null;

  const functionCount = graphData
    ? graphData.nodes.filter((node) => node.kind === "function").length
    : 0;
  const fileCount = graphData
    ? graphData.nodes.filter((node) => node.kind === "file").length
    : (selectedProject?.accepted_python_files ?? summaryData?.evaluation?.python_files ?? 0);

  const sharedVariables = graphData?.shared_variables ?? [];
  const primarySharedVar = sharedVariables[0];
  const otherSharedVars = sharedVariables.slice(1);

  const highestRisk = risksData?.risks[0];
  const riskyCount = risksData
    ? risksData.summary.high + risksData.summary.medium
    : summaryData
      ? summaryData.risks.high + summaryData.risks.medium
      : 0;

  const metrics = [
    {
      label: "Feature flags discovered",
      value: flagsData?.total ?? summaryData?.flags_discovered ?? 0,
      detail: "AST is_enabled(...) checks",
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
      label: "Python files analyzed",
      value: fileCount,
      detail: isUploadedProject ? "Uploaded archive .py files" : "Sample application source files",
      icon: FileCode2,
      tone: "primary" as const,
    },
    {
      label: "Graph nodes",
      value: graphData?.nodes.length ?? summaryData?.graph.nodes ?? 0,
      detail: "Feature, function, and file nodes",
      icon: GitBranch,
      tone: "primary" as const,
    },
    {
      label: "Risky combinations",
      value: riskyCount,
      detail: `${graphData?.edges.length ?? summaryData?.graph.edges ?? 0} graph relationships`,
      icon: ShieldAlert,
      tone: riskyCount > 0 ? ("danger" as const) : ("success" as const),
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
        description={
          selectedProject
            ? `Active workspace: ${selectedProject.project_name} (${isUploadedProject ? "Static Analysis Only" : "Trusted Bundled Demo"}).`
            : "Upload a Python project ZIP or analyze the bundled sample application."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => analyzeMutation.mutate({ projectId: selectedProjectId })}
              disabled={analyzeMutation.isPending || asyncJob.isActive}
            >
              {analyzeMutation.isPending ? <Loader2 className="animate-spin" /> : <Play />}
              {analyzeMutation.isPending ? "Analyzing..." : "Analyze Project"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void asyncJob.startAsyncAnalysis(selectedProjectId)}
              disabled={asyncJob.isActive || analyzeMutation.isPending}
            >
              {asyncJob.isActive ? <Loader2 className="animate-spin" /> : <Play />}
              {asyncJob.isActive ? "Running Job..." : "Analyze Async"}
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/flags">
                View Flags <ArrowRight />
              </Link>
            </Button>
          </div>
        }
      />

      <ProjectUploadPanel asyncJob={asyncJob} />

      <AsyncJobStatusPanel
        controller={asyncJob}
        projectName={selectedProject?.project_name ?? selectedProjectId}
        onRetry={() => void asyncJob.startAsyncAnalysis(selectedProjectId)}
      />

      {analyzeMutation.isError ? (
        <div className="mb-4">
          <ErrorPanel
            title="Project analysis failed"
            error={analyzeMutation.error}
            onRetry={() => analyzeMutation.mutate({ projectId: selectedProjectId })}
            isRetrying={analyzeMutation.isPending}
          />
        </div>
      ) : null}

      {analyzeMutation.isSuccess ? (
        <Panel className="mb-4 border-success/30 bg-success/5 px-4 py-3 text-xs text-foreground">
          <span className="font-semibold text-success">Static Analysis: Completed</span> for{" "}
          <span className="font-mono font-semibold">
            {analyzeMutation.data.project_name ?? selectedProjectId}
          </span>{" "}
          — {analyzeMutation.data.flags_discovered} flags discovered,{" "}
          {analyzeMutation.data.graph.nodes} graph nodes, {analyzeMutation.data.graph.edges} edges,{" "}
          {analyzeMutation.data.risks.high} high-risk / {analyzeMutation.data.risks.medium}{" "}
          medium-risk interaction(s).
          {isUploadedProject ? " Runtime Verification: Not Executed." : ""}
        </Panel>
      ) : null}

      {isLoading ? (
        <LoadingPanel title="Loading analysis metrics for selected project..." rows={4} />
      ) : primaryError && !summaryData ? (
        <ErrorPanel
          title="Unable to load dashboard metrics"
          error={primaryError}
          onRetry={refetchAll}
          isRetrying={flagsQuery.isFetching || graphQuery.isFetching || risksQuery.isFetching}
        />
      ) : !flagsData && !graphData && !summaryData ? (
        <EmptyPanel
          title="Project not analyzed yet"
          description={`Click Analyze Project or Analyze Async to run static AST flag discovery, dependency graph generation, and risk scoring on ${selectedProject?.project_name ?? selectedProjectId}.`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => analyzeMutation.mutate({ projectId: selectedProjectId })}
                disabled={analyzeMutation.isPending || asyncJob.isActive}
              >
                <Play />
                Analyze Project
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void asyncJob.startAsyncAnalysis(selectedProjectId)}
                disabled={asyncJob.isActive || analyzeMutation.isPending}
              >
                <Play />
                Analyze Async
              </Button>
            </div>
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
                detail={
                  flagsData
                    ? `${flagsData.total} flags from GET /flags`
                    : `${summaryData?.flags_discovered ?? 0} flags from async job results`
                }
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
                      key={`${usage.flag_name}:${usage.file_name}:${usage.function_name}:${usage.line_number ?? ""}`}
                      className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] sm:items-center"
                    >
                      <code className="font-mono text-xs font-semibold text-foreground">
                        {usage.flag_name}
                      </code>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {usage.function_name}() <span className="text-border">·</span>{" "}
                        {usage.file_name}
                        {usage.line_number ? `:${usage.line_number}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              ) : !flagsData && summaryData && summaryData.flags.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {summaryData.flags.map((flagName) => (
                    <code
                      key={flagName}
                      className="rounded-sm border border-border bg-background px-2 py-1 font-mono text-xs font-semibold text-foreground"
                    >
                      {flagName}
                    </code>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No supported is_enabled(...) feature-flag checks were found in this project.
                </p>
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
                    ? `${risksData.total_pairs_analyzed} flag pairs evaluated (static heuristic ranking)`
                    : summaryData
                      ? `${summaryData.risks.high} HIGH · ${summaryData.risks.medium} MEDIUM · ${summaryData.risks.low} LOW (from async job summary)`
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
                      {highestRisk.reachable_exceptions[0] ??
                        (highestRisk.shared_symbols.length > 0
                          ? `Shared: ${highestRisk.shared_symbols.join(", ")}`
                          : "Top evaluated pair")}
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
                  No pairwise flag interactions evaluated (fewer than 2 flags discovered).
                </p>
              )}
            </Panel>

            <Panel className="p-5 sm:p-6">
              <SectionHeading
                title="Verification status"
                detail={
                  isUploadedProject
                    ? "Static Analysis: Completed · Runtime Verification: Not Executed"
                    : resultsData?.executed_at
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
              {isUploadedProject ? (
                <div className="space-y-2 border border-border bg-background p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Static Analysis</span>
                    <span className="font-mono font-semibold text-success">Completed</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Runtime Verification</span>
                    <span className="font-mono font-semibold text-warning">Not Executed</span>
                  </div>
                  <p className="pt-1 text-[11px] leading-5 text-muted-foreground">
                    Uploaded Python code is never executed. Runtime verification requires a trusted
                    execution environment and application-specific test configuration.
                  </p>
                </div>
              ) : resultsQuery.isError ? (
                <p className="text-xs text-danger">{getErrorMessage(resultsQuery.error)}</p>
              ) : resultsData?.summary ? (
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
