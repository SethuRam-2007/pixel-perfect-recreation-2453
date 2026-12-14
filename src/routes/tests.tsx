import { createFileRoute } from "@tanstack/react-router";
import { CircleDashed, Terminal } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/tests")({
  head: () => ({
    meta: [
      { title: "Test generation · FlagLens" },
      { name: "description", content: "Review the test-generation interface while risk analysis is pending." },
      { property: "og:title", content: "Test generation · FlagLens" },
      { property: "og:description", content: "Review the test-generation interface while risk analysis is pending." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TestGenerationPage,
});

function TestGenerationPage() {
  return (
    <AppShell>
      <PageHeading eyebrow="Pending stage / test generation" title="Test generation" description="This workspace will hold generated scenarios and their execution output after risk analysis." />

      <Panel className="mb-4 border-border p-5 sm:p-6">
        <div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-muted text-muted-foreground"><CircleDashed className="size-5" /></span><div><h2 className="text-sm font-semibold text-foreground">No generated tests available</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Run risk analysis first; targeted test cases will be generated from the resulting findings.</p></div></div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <EmptyStage title="Generated Tests" detail="Flag pairs and scenarios produced by risk analysis." />
        <EmptyStage title="Test Execution" detail="Run status and captured output for generated tests." />
        <EmptyStage title="Verification Result" detail="Observed runtime evidence matched against each prediction." />
        <Panel className="min-h-44 p-5">
          <SectionHeading title="Console Output" detail="Execution logs will appear here" action={<Terminal className="size-4 text-muted-foreground" />} />
          <div className="space-y-2" aria-hidden="true"><Skeleton className="h-3 w-3/4" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-2/3" /></div>
        </Panel>
      </div>
    </AppShell>
  );
}

function EmptyStage({ title, detail }: { title: string; detail: string }) {
  return (
    <Panel className="min-h-44 p-5">
      <SectionHeading title={title} detail={detail} />
      <Skeleton className="mb-3 h-3 w-2/3" />
      <Skeleton className="h-3 w-1/2" />
    </Panel>
  );
}