import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Circle, FileCode2, GitBranch, ListTree } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { MetricTile, PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { analysisTotals, flags, sharedVariables, workflowStages } from "@/lib/flaglens-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Analysis summary · FlagLens" },
      { name: "description", content: "Review completed source discovery and dependency analysis, plus the next FlagLens workflow stages." },
      { property: "og:title", content: "Analysis summary · FlagLens" },
      { property: "og:description", content: "Review completed source discovery and dependency analysis, plus the next FlagLens workflow stages." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnalysisSummaryPage,
});

const metrics = [
  { label: "Feature flags discovered", value: analysisTotals.discoveredFlags, detail: "Source-level flag declarations", icon: FileCode2, tone: "primary" as const },
  { label: "Functions discovered", value: analysisTotals.discoveredFunctions, detail: "Function definitions in source", icon: ListTree, tone: "primary" as const },
  { label: "Files analyzed", value: analysisTotals.analyzedFiles, detail: "Sample application source files", icon: FileCode2, tone: "primary" as const },
  { label: "Graph nodes", value: analysisTotals.graphNodes, detail: "Feature, function, state, and file nodes", icon: GitBranch, tone: "primary" as const },
  { label: "Graph relationships", value: analysisTotals.graphRelationships, detail: "Dependency relationships detected", icon: GitBranch, tone: "primary" as const },
];

function AnalysisSummaryPage() {
  return (
    <AppShell>
      <PageHeading eyebrow="Source code / analysis pipeline" title="Analysis summary" description="Discovery and dependency analysis are complete. Risk detection has not been run." />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {metrics.map((metric) => <MetricTile key={metric.label} {...metric} />)}
      </div>

      <Panel className="mb-4 p-5 sm:p-6">
        <SectionHeading title="Workflow progress" detail="Sample application analysis · current run" />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {workflowStages.map((stage, index) => {
            const completed = stage.status === "complete";
            const StageIcon = completed ? Check : Circle;
            return (
              <li key={stage.id} className="flex min-w-0 items-center gap-3 border border-border bg-background px-3 py-3">
                <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${completed ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                  <StageIcon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0"><span className="block text-xs font-medium text-foreground">{stage.label}</span><span className={`mt-1 block text-[10px] ${completed ? "text-success" : "text-muted-foreground"}`}>{completed ? "Complete" : "Not run"}</span></span>
                {index < workflowStages.length - 1 ? <span className="sr-only">Then</span> : null}
              </li>
            );
          })}
        </ol>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
        <Panel className="p-5 sm:p-6">
          <SectionHeading title="Discovered source artifacts" detail="Feature flag declarations and entry functions" action={<Button asChild size="sm" variant="outline"><Link to="/flags">View discovery <ArrowRight /></Link></Button>} />
          <div className="divide-y divide-border">
            {flags.map((flag) => <div key={flag.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] sm:items-center"><code className="font-mono text-xs font-semibold text-foreground">{flag.id}</code><span className="font-mono text-[11px] text-muted-foreground">{flag.entryFunction} <span className="text-border">·</span> {flag.file}</span></div>)}
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <SectionHeading title="Shared variables detected" detail="From completed dependency analysis" />
          <div className="mb-4 flex items-start gap-3 border border-primary/25 bg-primary/5 p-3">
            <span className="mt-0.5 size-2 rounded-full bg-primary" />
            <div className="min-w-0"><code className="font-mono text-xs font-semibold text-foreground">payment_token</code><p className="mt-1 text-[11px] leading-5 text-muted-foreground">Shared state detected between order creation and payment processing.</p><p className="mt-1 font-mono text-[10px] text-muted-foreground">place_order() <span className="text-primary">↔</span> charge()</p></div>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Other discovered shared variables">{sharedVariables.filter((variable) => variable.emphasis === "supporting").map((variable) => <span className="rounded-sm border border-border px-2 py-1 font-mono text-[10px] text-muted-foreground" key={variable.name}>{variable.name}</span>)}</div>
          <Button asChild variant="ghost" size="sm" className="mt-4 -ml-3 text-primary"><Link to="/graph">Inspect dependency graph <ArrowRight /></Link></Button>
        </Panel>
      </div>
    </AppShell>
  );
}