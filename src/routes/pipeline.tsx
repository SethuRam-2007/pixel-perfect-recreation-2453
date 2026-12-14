import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, Check, Circle, Code2, FileCheck2, GitBranch, ListChecks, ScanSearch, Sparkles } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { workflowStages } from "@/lib/flaglens-data";

export const Route = createFileRoute("/pipeline")({
  head: () => ({
    meta: [
      { title: "Analysis pipeline · FlagLens" },
      { name: "description", content: "Trace the FlagLens source analysis pipeline from discovery through explanation." },
      { property: "og:title", content: "Analysis pipeline · FlagLens" },
      { property: "og:description", content: "Trace the FlagLens source analysis pipeline from discovery through explanation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnalysisPipelinePage,
});

const pipelineNodes = [
  { label: "Source Code", detail: "Sample application", icon: Code2, to: "/" as const },
  { label: workflowStages[1].label, detail: "4 feature flags discovered", icon: ScanSearch, to: "/flags" as const },
  { label: workflowStages[2].label, detail: "24 nodes · 34 relationships", icon: GitBranch, to: "/graph" as const },
  { label: workflowStages[3].label, detail: "Risk Engine Not Executed Yet", icon: ListChecks, to: "/risks" as const },
  { label: workflowStages[4].label, detail: "No generated tests available", icon: FileCheck2, to: "/tests" as const },
  { label: workflowStages[5].label, detail: "Verification not run", icon: Check, to: "/results" as const },
  { label: workflowStages[6].label, detail: "No risk explanations available yet", icon: Sparkles, to: "/explain" as const },
] as const;

function AnalysisPipelinePage() {
  return (
    <AppShell>
      <PageHeading eyebrow="System architecture / source analysis" title="Analysis pipeline" description="From source code to feature discovery, dependency mapping, and the upcoming analysis stages." />
      <Panel className="p-5 sm:p-6">
        <SectionHeading title="Analysis workflow" detail="Completed stages are based on the current sample-application results" />
        <ol className="mx-auto max-w-3xl">
          {pipelineNodes.map((node, index) => {
            const completed = index > 0 && workflowStages[index - 1]?.status === "complete";
            const Icon = node.icon;
            return (
              <li className="flex flex-col items-center" key={node.label}>
                <Link to={node.to} className={`flex w-full items-center gap-4 border px-4 py-4 transition-colors hover:border-primary/50 sm:px-5 ${completed ? "border-success/30 bg-success/5" : "border-border bg-background"}`}>
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-sm ${completed ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}><Icon className="size-4" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">{node.label}</span><span className="mt-1 block text-[11px] text-muted-foreground">{node.detail}</span></span>
                  <span className={`shrink-0 text-[10px] ${completed ? "text-success" : "text-muted-foreground"}`}>{completed ? "Complete" : "Pending"}</span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
                {index < pipelineNodes.length - 1 ? <span className="flex h-7 items-center text-muted-foreground" aria-hidden="true"> <ArrowDown className="size-4" /></span> : null}
              </li>
            );
          })}
        </ol>
      </Panel>
      <div className="mt-4 flex items-center gap-2 text-[10px] text-muted-foreground"><Circle className="size-3" />Pending stages show the planned analysis structure; no results have been fabricated.</div>
    </AppShell>
  );
}