import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Play } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { ErrorPanel } from "@/components/flaglens/state-panels";
import { PageHeading, Panel } from "@/components/flaglens/visuals";
import { WorkflowVisualization } from "@/components/flaglens/workflow-visualization";
import { Button } from "@/components/ui/button";
import {
  useAnalyzeMutation,
  useGenerateTestsMutation,
  useRunTestsMutation,
} from "@/hooks/use-flaglens";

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
  const analyzeMutation = useAnalyzeMutation();
  const generateTestsMutation = useGenerateTestsMutation();
  const runTestsMutation = useRunTestsMutation();

  const activeError =
    analyzeMutation.error ?? generateTestsMutation.error ?? runTestsMutation.error;

  return (
    <AppShell>
      <PageHeading
        eyebrow="System architecture / source analysis"
        title="Analysis Pipeline"
        description="Execute and inspect each stage of the FlagLens pipeline from source discovery through verification and explainability."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => analyzeMutation.mutate(undefined)}
              disabled={analyzeMutation.isPending}
            >
              {analyzeMutation.isPending ? <Loader2 className="animate-spin" /> : <Play />}
              Analyze Project
            </Button>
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
          </div>
        }
      />

      {activeError ? (
        <div className="mb-4">
          <ErrorPanel title="Pipeline action failed" error={activeError} />
        </div>
      ) : null}

      {runTestsMutation.isSuccess ? (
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
