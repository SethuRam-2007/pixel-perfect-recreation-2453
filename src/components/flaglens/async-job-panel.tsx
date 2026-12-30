import { AlertTriangle, CheckCircle2, Clock3, Loader2, RefreshCw, X } from "lucide-react";

import { Panel } from "@/components/flaglens/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AsyncAnalysisJobController, AsyncJobUiState } from "@/hooks/use-async-analysis-job";
import { cn } from "@/lib/utils";

const JOB_STATE_META: Record<
  Exclude<AsyncJobUiState, "idle">,
  { label: string; badgeClass: string; panelClass: string }
> = {
  submitting: {
    label: "Queued",
    badgeClass: "border-primary/40 bg-primary/10 text-primary",
    panelClass: "border-primary/30 bg-primary/5",
  },
  queued: {
    label: "Queued",
    badgeClass: "border-primary/40 bg-primary/10 text-primary",
    panelClass: "border-primary/30 bg-primary/5",
  },
  running: {
    label: "Running",
    badgeClass: "border-warning/40 bg-warning/10 text-warning",
    panelClass: "border-warning/30 bg-warning/5",
  },
  succeeded: {
    label: "Succeeded",
    badgeClass: "border-success/40 bg-success/10 text-success",
    panelClass: "border-success/30 bg-success/5",
  },
  failed: {
    label: "Failed",
    badgeClass: "border-danger/40 bg-danger/10 text-danger",
    panelClass: "border-danger/40 bg-danger/5",
  },
  expired: {
    label: "Expired",
    badgeClass: "border-warning/40 bg-warning/10 text-warning",
    panelClass: "border-warning/40 bg-warning/5",
  },
};

export function AsyncJobStatusPanel({
  controller,
  projectName,
  onRetry,
}: {
  controller: AsyncAnalysisJobController;
  projectName?: string | undefined;
  onRetry?: (() => void) | undefined;
}) {
  if (controller.uiState === "idle") {
    return null;
  }

  const meta = JOB_STATE_META[controller.uiState];
  const isSpinning =
    controller.uiState === "submitting" ||
    controller.uiState === "queued" ||
    controller.uiState === "running";

  const Icon =
    controller.uiState === "succeeded"
      ? CheckCircle2
      : controller.uiState === "failed"
        ? AlertTriangle
        : controller.uiState === "expired"
          ? Clock3
          : Loader2;

  return (
    <Panel className={cn("mb-4 px-4 py-3 text-xs text-foreground", meta.panelClass)} role="status">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Icon
            className={cn(
              "mt-0.5 size-4 shrink-0",
              isSpinning && "animate-spin text-primary",
              controller.uiState === "succeeded" && "text-success",
              controller.uiState === "failed" && "text-danger",
              controller.uiState === "expired" && "text-warning",
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">Async Analysis Job</span>
              <Badge
                variant="outline"
                className={cn("rounded-sm font-mono text-[10px]", meta.badgeClass)}
              >
                {meta.label}
              </Badge>
              {controller.job ? (
                <code className="font-mono text-[11px] text-muted-foreground">
                  {controller.job.job_id}
                </code>
              ) : null}
              {controller.job?.deduplicated ? (
                <Badge variant="outline" className="rounded-sm font-mono text-[10px]">
                  Reused active/idempotent job
                </Badge>
              ) : null}
            </div>

            {controller.uiState === "submitting" ? (
              <p className="text-muted-foreground">
                Submitting async analysis job via{" "}
                <code className="font-mono">POST /jobs/analyze</code>...
              </p>
            ) : null}

            {controller.uiState === "queued" || controller.uiState === "running" ? (
              <p className="text-muted-foreground">
                Polling{" "}
                <code className="font-mono">GET /jobs/{controller.job?.job_id ?? "..."}</code> for{" "}
                <span className="font-mono font-semibold text-foreground">
                  {projectName ?? controller.projectId}
                </span>
                {controller.job?.stage ? ` · stage: ${controller.job.stage}` : ""}
                {controller.job ? ` · attempt ${controller.job.attempt}` : ""}
                {controller.pollCount > 0 ? ` · checks: ${controller.pollCount}` : ""}
              </p>
            ) : null}

            {controller.uiState === "succeeded" && controller.result ? (
              <p className="text-foreground">
                Retrieved results for{" "}
                <span className="font-mono font-semibold">
                  {controller.result.project_name ?? controller.projectId}
                </span>{" "}
                — {controller.result.flags_discovered} flags discovered,{" "}
                {controller.result.graph.nodes} graph nodes, {controller.result.graph.edges} edges,{" "}
                {controller.result.risks.high} high-risk / {controller.result.risks.medium}{" "}
                medium-risk interaction(s).
                {controller.result.source_type === "uploaded"
                  ? " Runtime Verification: Not Executed."
                  : ""}
              </p>
            ) : null}

            {(controller.uiState === "failed" || controller.uiState === "expired") &&
            controller.errorMessage ? (
              <p className={controller.uiState === "failed" ? "text-danger" : "text-warning"}>
                {controller.errorMessage}
              </p>
            ) : null}

            {isSpinning ? (
              <p className="text-[11px] text-muted-foreground">
                Stops tracking this job in your browser. Analysis may continue on the server.
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {(controller.uiState === "failed" || controller.uiState === "expired") && onRetry ? (
            <Button type="button" size="sm" variant="outline" onClick={onRetry}>
              <RefreshCw />
              Retry Async
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={controller.resetJobState}
            aria-label={
              isSpinning ? "Stop tracking async job in browser" : "Dismiss async job status"
            }
          >
            <X />
            {isSpinning ? "Stop Tracking" : "Dismiss"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
