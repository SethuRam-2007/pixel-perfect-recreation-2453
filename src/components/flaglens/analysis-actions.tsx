import { Loader2, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { AsyncAnalysisJobController } from "@/hooks/use-async-analysis-job";
import type { useAnalyzeMutation } from "@/hooks/use-flaglens";

export function AnalysisActionButtons({
  selectedProjectId,
  analyzeMutation,
  asyncJob,
  syncLabel = "Analyze Project",
  syncVariant = "outline",
  asyncVariant = "secondary",
}: {
  selectedProjectId: string | null;
  analyzeMutation: ReturnType<typeof useAnalyzeMutation>;
  asyncJob: AsyncAnalysisJobController;
  syncLabel?: string;
  syncVariant?: "default" | "outline" | "secondary";
  asyncVariant?: "default" | "outline" | "secondary";
}) {
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={syncVariant}
        onClick={() => {
          if (selectedProjectId) {
            analyzeMutation.mutate({ projectId: selectedProjectId });
          }
        }}
        disabled={!selectedProjectId || analyzeMutation.isPending || asyncJob.isActive}
      >
        {analyzeMutation.isPending ? <Loader2 className="animate-spin" /> : <Play />}
        {analyzeMutation.isPending ? "Analyzing..." : syncLabel}
      </Button>
      <Button
        type="button"
        size="sm"
        variant={asyncVariant}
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
    </>
  );
}
