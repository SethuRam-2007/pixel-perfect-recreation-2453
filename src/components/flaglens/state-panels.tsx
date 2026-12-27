import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, CircleDashed, Loader2, RefreshCw } from "lucide-react";

import { Panel } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiBaseUrl, getErrorMessage } from "@/lib/flaglens-api";

export function LoadingPanel({
  title = "Loading backend data...",
  rows = 3,
}: {
  title?: string;
  rows?: number;
}) {
  return (
    <Panel className="p-5 sm:p-6" aria-busy="true">
      <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
        <span>{title}</span>
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} className="h-4 w-full" />
        ))}
      </div>
    </Panel>
  );
}

export function ErrorPanel({
  title = "Backend request failed",
  error,
  onRetry,
  isRetrying = false,
  action,
}: {
  title?: string;
  error: unknown;
  onRetry?: () => void;
  isRetrying?: boolean;
  action?: ReactNode;
}) {
  return (
    <Panel className="border-danger/40 bg-danger/5 p-5 sm:p-6" role="alert">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-danger/15 text-danger">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
              {getErrorMessage(error)}
            </p>
            <p className="mt-2 font-mono text-[10px] text-muted-foreground">
              Backend URL: {getApiBaseUrl()}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {onRetry ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              disabled={isRetrying}
            >
              <RefreshCw className={isRetrying ? "animate-spin" : ""} />
              Retry
            </Button>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}

export function EmptyPanel({
  title,
  description,
  action,
  tone = "neutral",
}: {
  title: string;
  description: string;
  action?: ReactNode;
  tone?: "neutral" | "warning";
}) {
  const wrapperTone =
    tone === "warning" ? "border-warning/30 bg-warning/5" : "border-border bg-card";
  const iconTone =
    tone === "warning" ? "bg-warning/10 text-warning" : "bg-muted text-muted-foreground";

  return (
    <Panel className={`${wrapperTone} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={`flex size-9 shrink-0 items-center justify-center rounded-sm ${iconTone}`}
          >
            <CircleDashed className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">{description}</p>
          </div>
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
    </Panel>
  );
}

export function NoProjectSelectedPanel({
  onLoadSample,
  showWorkspaceLink = false,
}: {
  onLoadSample: () => void;
  showWorkspaceLink?: boolean;
}) {
  return (
    <EmptyPanel
      title="No project selected"
      description="Upload a Python project (.zip), choose an existing workspace from the project selector, or explicitly load the bundled Sample Demo to view analysis results."
      action={
        <div className="flex flex-wrap items-center gap-2">
          {showWorkspaceLink ? (
            <Button asChild size="sm">
              <Link to="/">Go to Workspace</Link>
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="outline" onClick={onLoadSample}>
            Load Sample Demo
          </Button>
        </div>
      }
    />
  );
}
