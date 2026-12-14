import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CircleDashed, Lightbulb } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/explain")({
  head: () => ({
    meta: [
      { title: "Explanation · FlagLens" },
      { name: "description", content: "Review explanation-stage availability after risk analysis and verification." },
      { property: "og:title", content: "Explanation · FlagLens" },
      { property: "og:description", content: "Review explanation-stage availability after risk analysis and verification." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ExplanationPage,
});

function ExplanationPage() {
  return (
    <AppShell>
      <PageHeading eyebrow="Pending stage / explanation" title="Analysis explanation" description="This view will explain evidence produced by the risk engine and verification run." />
      <Panel className="mb-4 p-5 sm:p-6">
        <div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-muted text-muted-foreground"><CircleDashed className="size-5" /></span><div><h2 className="text-sm font-semibold text-foreground">No risk explanations available yet</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">The shared-variable findings are visible in dependency analysis. Risk evidence and verification results have not been generated.</p></div></div>
      </Panel>
      <Panel className="p-5 sm:p-6"><SectionHeading title="Explanation evidence" detail="Evidence, confidence, and recommended actions will appear here" action={<Lightbulb className="size-4 text-muted-foreground" />} /><p className="text-xs leading-5 text-muted-foreground">No evidence has been produced for an explanation.</p><Button asChild variant="ghost" size="sm" className="mt-3 -ml-3 text-primary"><Link to="/pipeline">View analysis pipeline <ArrowRight /></Link></Button></Panel>
    </AppShell>
  );
}