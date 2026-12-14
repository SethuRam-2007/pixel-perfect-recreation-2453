import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleDashed, Terminal } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Verification · FlagLens" },
      { name: "description", content: "Review the verification workspace while test generation and execution are pending." },
      { property: "og:title", content: "Verification · FlagLens" },
      { property: "og:description", content: "Review the verification workspace while test generation and execution are pending." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VerificationResultsPage,
});

function VerificationResultsPage() {
  return (
    <AppShell>
      <PageHeading eyebrow="Pending stage / verification" title="Verification" description="Execution output will be available after tests are generated and run." />
      <Panel className="mb-4 border-warning/30 bg-warning/5 p-5 sm:p-6">
        <div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-warning/10 text-warning"><CircleDashed className="size-5" /></span><div><h2 className="text-sm font-semibold text-foreground">Verification Not Run Yet</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">No tests have been generated or executed. This page will show observed results when the verification stage is available.</p></div></div>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="min-h-48 p-5"><SectionHeading title="Verification result" detail="No execution record" /><div className="flex min-h-20 items-center justify-center text-xs text-muted-foreground">No verification results available.</div></Panel>
        <Panel className="min-h-48 overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5"><SectionHeading title="Console output" detail="Execution logs" /><Terminal className="size-4 text-muted-foreground" /></div>
          <div className="flex min-h-28 items-center justify-center bg-background px-5 font-mono text-[11px] text-muted-foreground">No console output available.</div>
        </Panel>
      </div>
      <div className="mt-4 border-t border-border pt-4"><Button asChild variant="outline" size="sm"><Link to="/tests">View test generation <span className="sr-only">page</span></Link></Button></div>
    </AppShell>
  );
}