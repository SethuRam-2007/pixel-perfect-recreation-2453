import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/flaglens/app-shell";
import { WorkflowVisualization } from "@/components/flaglens/workflow-visualization";
import { PageHeading } from "@/components/flaglens/visuals";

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

function AnalysisPipelinePage() {
  return (
    <AppShell>
      <PageHeading eyebrow="System architecture / source analysis" title="Analysis Pipeline" description="Follow the engineering workflow from source code through feature discovery, dependencies, and pending analysis stages." />
      <WorkflowVisualization variant="architecture" />
      <p className="mt-4 text-[10px] text-muted-foreground">Risk Intelligence may show separate development preview data; the Risk Detection stage remains pending until backend integration.</p>
    </AppShell>
  );
}