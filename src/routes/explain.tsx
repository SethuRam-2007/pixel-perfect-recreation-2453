import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Lightbulb } from "lucide-react";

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
import { PageHeading, Panel, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAsyncAnalysisJob } from "@/hooks/use-async-analysis-job";
import { useAnalyzeMutation, useExplanationsQuery } from "@/hooks/use-flaglens";
import { riskLevelToPillStatus } from "@/lib/flaglens-api";

export const Route = createFileRoute("/explain")({
  head: () => ({
    meta: [
      { title: "Explanation · FlagLens" },
      {
        name: "description",
        content: "Read human-readable explanations and evidence highlights from GET /explanations.",
      },
      { property: "og:title", content: "Explanation · FlagLens" },
      {
        property: "og:description",
        content: "Read human-readable explanations and evidence highlights from GET /explanations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ExplanationPage,
});

function ExplanationPage() {
  const {
    selectedProjectId,
    selectedProject,
    hasSelectedProject,
    isUploadedProject,
    selectSampleProject,
  } = useProjectContext();
  const explanationsQuery = useExplanationsQuery();
  const analyzeMutation = useAnalyzeMutation();
  const asyncJob = useAsyncAnalysisJob();
  const [selectedPairId, setSelectedPairId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedPairId(null);
  }, [selectedProjectId]);

  const report = hasSelectedProject ? explanationsQuery.data : null;
  const items = report?.explanations ?? [];
  const selected = items.find((item) => item.pair_id === selectedPairId) ?? items[0] ?? null;

  return (
    <AppShell>
      <PageHeading
        eyebrow={`Stage 6 / explainability · ${selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}`}
        title="Analysis explanation"
        description={
          !hasSelectedProject
            ? "Select or upload a Python project to inspect evidence-backed interaction explanations."
            : isUploadedProject
              ? "Human-readable root-cause explanations grounded strictly in static AST and dependency evidence (runtime verification not executed)."
              : "Human-readable root-cause explanations combining static risk evidence and runtime verification results from GET /explanations."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AnalysisActionButtons
              selectedProjectId={selectedProjectId}
              analyzeMutation={analyzeMutation}
              asyncJob={asyncJob}
            />
            <Button asChild size="sm" variant="outline">
              <Link to="/pipeline">
                View Pipeline <ArrowRight />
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
      ) : explanationsQuery.isLoading ? (
        <LoadingPanel title="Loading risk explanations from GET /explanations..." rows={5} />
      ) : explanationsQuery.isError ? (
        <ErrorPanel
          title="Unable to load explanations"
          error={explanationsQuery.error}
          onRetry={() => void explanationsQuery.refetch()}
          isRetrying={explanationsQuery.isFetching}
        />
      ) : !report ? (
        <EmptyPanel
          title="No risk explanations available yet"
          description="Run Analyze Project or Analyze Async to generate static risk evidence and human-readable explanations for the selected project."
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
      ) : items.length === 0 ? (
        <EmptyPanel
          tone="warning"
          title="No pairwise flag explanations to display"
          description="This project has fewer than two discovered feature flags, so no pairwise interactions were evaluated."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.35fr)]">
          <Panel className="overflow-hidden">
            <div className="border-b border-border p-4 sm:p-5">
              <SectionHeading
                title="Explained pairs"
                detail={`${report.total_explanations} pairs · ${report.source_results ? "Verified with runtime results" : "Static analysis evidence only"}`}
              />
            </div>
            <div className="divide-y divide-border">
              {items.map((item) => {
                const isSelected = selected?.pair_id === item.pair_id;
                return (
                  <button
                    key={item.pair_id}
                    type="button"
                    onClick={() => setSelectedPairId(item.pair_id)}
                    className={`w-full space-y-2 p-4 text-left transition-colors hover:bg-accent/40 sm:px-5 ${
                      isSelected ? "bg-primary/10" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono text-xs font-semibold text-foreground">
                        {item.flags.join(" + ")}
                      </code>
                      <StatusPill status={riskLevelToPillStatus(item.risk_level)} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground">
                      <span>Score {item.risk_score}/100</span>
                      <span>·</span>
                      <span
                        className={
                          item.verification_status === "CONFIRMED_FAILURE"
                            ? "font-semibold text-danger"
                            : "text-muted-foreground"
                        }
                      >
                        {item.verification_status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </Panel>

          {selected ? (
            <Panel className="p-5 sm:p-6">
              <SectionHeading
                title={selected.flags.join(" + ")}
                detail={`Score ${selected.risk_score}/100 · Verification: ${selected.verification_status}${selected.test_status ? ` (App ${selected.test_status})` : ""}`}
                action={<Lightbulb className="size-4 text-primary" />}
              />

              {selected.exception ? (
                <div className="mb-4 border border-danger/35 bg-danger/5 px-4 py-3 font-mono text-xs text-danger">
                  Confirmed Exception: {selected.exception.type}: {selected.exception.message}
                </div>
              ) : null}

              <div className="mb-5 space-y-3 whitespace-pre-line text-xs leading-6 text-foreground">
                {selected.explanation}
              </div>

              <div className="mb-5 grid gap-3 sm:grid-cols-3">
                <div className="border border-border bg-background p-3">
                  <p className="text-[10px] text-muted-foreground">Shared symbols</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {selected.shared_symbols.length > 0 ? (
                      selected.shared_symbols.map((sym) => (
                        <Badge key={sym} variant="outline" className="font-mono text-[10px]">
                          {sym}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-[11px] text-muted-foreground">None</span>
                    )}
                  </div>
                </div>
                <div className="border border-border bg-background p-3">
                  <p className="text-[10px] text-muted-foreground">Affected modules</p>
                  <p className="mt-1.5 font-mono text-[11px] text-foreground">
                    {selected.affected_modules.join(", ") || "None"}
                  </p>
                </div>
                <div className="border border-border bg-background p-3">
                  <p className="text-[10px] text-muted-foreground">Affected functions</p>
                  <p className="mt-1.5 font-mono text-[11px] text-foreground">
                    {selected.affected_functions.map((fn) => `${fn}()`).join(", ") || "None"}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  Evidence highlights
                </p>
                {selected.evidence_highlights.length > 0 ? (
                  <ul className="space-y-2">
                    {selected.evidence_highlights.map((highlight, idx) => (
                      <li
                        key={idx}
                        className="border border-border bg-background px-3 py-2.5 font-mono text-[11px] leading-5 text-muted-foreground"
                      >
                        {highlight}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No conflicting static evidence signals were recorded for this pair.
                  </p>
                )}
              </div>
            </Panel>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
