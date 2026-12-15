import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, Check, Circle } from "lucide-react";

import { Panel, SectionHeading } from "@/components/flaglens/visuals";
import { workflowStages } from "@/lib/flaglens-data";

export function WorkflowVisualization({ variant }: { variant: "dashboard" | "architecture" }) {
  const compact = variant === "dashboard";

  return (
    <Panel className="p-5 sm:p-6">
      <SectionHeading
        title={compact ? "Analysis Pipeline" : "Workflow stages"}
        detail={compact ? "Completed discovery and dependency analysis · downstream stages remain pending" : "Stage status reflects completed analysis and backend availability"}
      />
      <ol className={compact ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7" : "mx-auto max-w-3xl"}>
        {workflowStages.map((stage, index) => {
          const completed = stage.status === "complete";
          const StageIcon = completed ? Check : Circle;

          return (
            <li className={compact ? "min-w-0" : "flex flex-col items-center"} key={stage.id}>
              <Link
                to={stage.to}
                className={`flex min-w-0 items-center gap-3 border px-3 py-3 transition-colors hover:border-primary/50 sm:px-4 ${compact ? "h-full" : "w-full gap-4 py-4 sm:px-5"} ${completed ? "border-success/30 bg-success/5" : "border-border bg-background"}`}
              >
                <span className={`flex size-8 shrink-0 items-center justify-center rounded-sm ${completed ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                  <StageIcon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-foreground">{stage.label}</span>
                  <span className="mt-1 block text-[10px] leading-4 text-muted-foreground">{stage.detail}</span>
                </span>
                <span className={`shrink-0 text-[9px] ${completed ? "text-success" : "text-muted-foreground"}`}>{completed ? "Complete" : "Pending"}</span>
                {compact ? null : <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
              </Link>
              {!compact && index < workflowStages.length - 1 ? <span className="flex h-7 items-center text-muted-foreground" aria-hidden="true"><ArrowDown className="size-4" /></span> : null}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}