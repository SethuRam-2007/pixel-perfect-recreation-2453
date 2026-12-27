import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Play, ShieldOff } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { AsyncJobStatusPanel } from "@/components/flaglens/async-job-panel";
import { useProjectContext } from "@/components/flaglens/project-context";
import { ErrorPanel, NoProjectSelectedPanel } from "@/components/flaglens/state-panels";
import { PageHeading, Panel } from "@/components/flaglens/visuals";
import { WorkflowVisualization } from "@/components/flaglens/workflow-visualization";
import { Button } from "@/components/ui/button";
import {
  useAnalyzeMutation,
  useGenerateTestsMutation,
  useRunTestsMutation,
} from "@/hooks/use-flaglens";
import { useAsyncAnalysisJob } from "@/hooks/use-async-analysis-job";

export const Route = createFileRoute("/pipeline")({
  head: () => ({
    meta: [
      { title: "Analysis pipeline · FlagLens" },
      {
        name: "description",
        content: "Trace the FlagLens source analysis pipeline from discovery through explanation.",
      },
      { property: "og:title", content: "Analysis pipeline · FlagLens" },
      {
        property: "og:description",
        content: "Trace the FlagLens source analysis pipeline from discovery through explanation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnalysisPipelinePage,
});

function AnalysisPipelinePage() {
  const {
    selectedProjectId,
    selectedProject,
    hasSelectedProject,
    isSampleProject,
    isUploadedProject,
    selectSampleProject,
  } = useProjectContext();
  const analyzeMutation = useAnalyzeMutation();
  const asyncJob = useAsyncAnalysisJob();
  const generateTestsMutation = useGenerateTestsMutation();
  const runTestsMutation = useRunTestsMutation();

  const activeError =
    analyzeMutation.error ?? generateTestsMutation.error ?? runTestsMutation.error;

  return (
    <AppShell>
      <PageHeading
        eyebrow={`System architecture / source analysis · ${selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}`}
        title="Analysis Pipeline"
        description={
          !hasSelectedProject
            ? "Select or upload a Python project to inspect live pipeline stages from AST discovery through explanation."
            : isUploadedProject
              ? "Uploaded projects execute static AST discovery, dependency graphing, risk scoring, and explanation generation without running untrusted code."
              : "Execute and inspect each stage of the FlagLens pipeline from source discovery through verification and explainability."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (selectedProjectId) {
                  analyzeMutation.mutate({ projectId: selectedProjectId });
                }
              }}
              disabled={!selectedProjectId || analyzeMutation.isPending || asyncJob.isActive}
            >
              {analyzeMutation.isPending ? <Loader2 className="animate-spin" /> : <Play />}
              Analyze Project
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                if (selectedProjectId) {
                  void asyncJob.startAsyncAnalysis(selectedProjectId);
                }
              }}
              disabled={!selectedProjectId || asyncJob.isActive || analyzeMutation.isPending}
            >
              {asyncJob.isActive ? <Loader2 className="animate-spin" /> : <Play />}
              {asyncJob.isActive ? "Running Job..." : "Analyze Async"}
            </Button>
            {isSampleProject ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => generateTestsMutation.mutate()}
                  disabled={generateTestsMutation.isPending}
                >
                  {generateTestsMutation.isPending ? <Loader2 className="animate-spin" /> : null}
                  Generate Tests
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => runTestsMutation.mutate()}
                  disabled={runTestsMutation.isPending}
                >
                  {runTestsMutation.isPending ? <Loader2 className="animate-spin" /> : null}
                  Execute Tests
                </Button>
              </>
            ) : isUploadedProject ? (
              <span className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-muted/40 px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">
                <ShieldOff className="size-3.5" aria-hidden="true" />
                Runtime execution disabled for uploads
              </span>
            ) : null}
          </div>
        }
      />

      {!hasSelectedProject ? (
        <div className="mb-5">
          <NoProjectSelectedPanel showWorkspaceLink onLoadSample={selectSampleProject} />
        </div>
      ) : null}

      <AsyncJobStatusPanel
        controller={asyncJob}
        projectName={selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}
        onRetry={() => {
          if (selectedProjectId) {
            void asyncJob.startAsyncAnalysis(selectedProjectId);
          }
        }}
      />

      {activeError && hasSelectedProject ? (
        <div className="mb-4">
          <ErrorPanel title="Pipeline action failed" error={activeError} />
        </div>
      ) : null}

      {runTestsMutation.isSuccess && isSampleProject && runTestsMutation.data.summary ? (
        <Panel className="mb-4 border-success/30 bg-success/5 px-4 py-3 text-xs text-foreground">
          Executed {runTestsMutation.data.summary.total} tests:{" "}
          {runTestsMutation.data.summary.passed} baseline pass,{" "}
          {runTestsMutation.data.summary.confirmed_failures} confirmed interaction failure(s).
        </Panel>
      ) : null}

      <WorkflowVisualization variant="architecture" />
    </AppShell>
  );
}
