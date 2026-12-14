import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, CircleDashed, ListTree } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { flags } from "@/lib/flaglens-data";

export const Route = createFileRoute("/risks")({
  head: () => ({
    meta: [
      { title: "Risk analysis · FlagLens" },
      { name: "description", content: "Review the pending risk-engine analysis structure for discovered feature flags." },
      { property: "og:title", content: "Risk analysis · FlagLens" },
      { property: "og:description", content: "Review the pending risk-engine analysis structure for discovered feature flags." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RiskAnalysisPage,
});

function RiskAnalysisPage() {
  return (
    <AppShell>
      <PageHeading eyebrow="Pending stage / risk analysis" title="Risk analysis" description="The analysis structure is ready. Risk detection has not been run on the discovered dependencies." />

      <Panel className="mb-4 border-warning/30 bg-warning/5 p-5 sm:p-6">
        <div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-warning/10 text-warning"><CircleDashed className="size-5" /></span><div><h2 className="text-sm font-semibold text-foreground">Risk Engine Not Executed Yet</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">Dependency analysis is complete; risk scores and findings will appear here after the risk engine runs.</p></div></div>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="border-b border-border p-4 sm:p-5"><SectionHeading title="Flag-pair analysis" detail="Waiting for risk-engine output" action={<span className="flex items-center gap-1.5 text-[10px] text-muted-foreground"><ListTree className="size-3.5" />{flags.length} discovered flags</span>} /></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left">
            <thead className="bg-muted/30 text-[10px] uppercase tracking-[0.1em] text-muted-foreground"><tr><th className="px-5 py-3 font-medium">Flag Pair</th><th className="px-5 py-3 font-medium">Risk Score</th><th className="px-5 py-3 font-medium">Risk Level</th><th className="px-5 py-3 font-medium">Evidence</th></tr></thead>
            <tbody className="divide-y divide-border">
              {Array.from({ length: 4 }, (_, index) => <tr key={index}><td className="px-5 py-4"><div className="flex items-center gap-2"><Skeleton className="h-3 w-24" /><span className="text-xs text-muted-foreground">+</span><Skeleton className="h-3 w-24" /></div></td><td className="px-5 py-4"><Skeleton className="h-3 w-12" /></td><td className="px-5 py-4"><Skeleton className="h-5 w-16 rounded-sm" /></td><td className="px-5 py-4"><Skeleton className="h-3 w-32" /></td></tr>)}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border px-5 py-3 text-[10px] text-muted-foreground">Placeholder rows only · no risk results are available yet.</p>
      </Panel>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[11px] text-muted-foreground">
        <span>34 dependency relationships available for risk analysis</span>
        <Button type="button" size="sm" variant="outline" disabled aria-disabled="true">Run risk engine <ArrowRight /></Button>
      </div>
    </AppShell>
  );
}