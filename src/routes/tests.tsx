import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, CirclePlay, FlaskConical, Square } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { runScenario, testScenarios, type ScenarioResult } from "@/lib/flaglens-data";

export const Route = createFileRoute("/tests")({
  head: () => ({
    meta: [
      { title: "Test scenarios · FlagLens" },
      { name: "description", content: "Run targeted feature flag interaction scenarios and inspect the simulated outcome." },
      { property: "og:title", content: "Test scenarios · FlagLens" },
      { property: "og:description", content: "Run targeted feature flag interaction scenarios and inspect the simulated outcome." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: InteractionTestsPage,
});

type RunRecord = { name: string; result: ScenarioResult };

function InteractionTestsPage() {
  const [latestRun, setLatestRun] = useState<RunRecord | null>(null);

  return (
    <AppShell>
      <PageHeading eyebrow="Analysis / generated coverage" title="Interaction tests" description="Targeted scenarios isolate each flag, then exercise the high-risk combination." actions={<Button asChild size="sm" variant="outline"><Link to="/results">Verification log <ArrowRight /></Link></Button>} />

      <Panel className="mb-5 p-5 sm:p-6">
        <SectionHeading title="Generated test suite" detail="checkout-platform · latest source snapshot" />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="border-l-2 border-primary pl-3"><p className="text-[10px] text-muted-foreground">Scenarios</p><p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{testScenarios.length}</p></div>
          <div className="border-l-2 border-success pl-3"><p className="text-[10px] text-muted-foreground">Passing isolation cases</p><p className="mt-1 text-lg font-semibold tabular-nums text-foreground">2</p></div>
          <div className="border-l-2 border-danger pl-3"><p className="text-[10px] text-muted-foreground">Expected interaction failure</p><p className="mt-1 text-lg font-semibold tabular-nums text-foreground">1</p></div>
        </div>
      </Panel>

      <div className="space-y-3">
        {testScenarios.map((scenario, index) => (
          <Panel className="p-5 sm:p-6" key={scenario.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2"><span className="font-mono text-[10px] text-muted-foreground">SCENARIO {String(index + 1).padStart(2, "0")}</span><StatusPill status={scenario.status} /></div>
                <h2 className="break-all font-mono text-sm font-semibold text-foreground">{scenario.name}</h2>
              </div>
              <Button size="sm" variant={scenario.status === "FAILED" ? "destructive" : "outline"} onClick={() => setLatestRun({ name: scenario.name, result: runScenario(scenario.enabledFlags) })}>
                <CirclePlay className="size-4" /> Run test
              </Button>
            </div>
            <div className="mt-5 grid gap-5 border-t border-border pt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(180px,0.8fr)]">
              <div><p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Flags enabled</p><ul className="space-y-1.5">{scenario.enabledFlags.map((flag) => <li key={flag} className="flex items-center gap-2 font-mono text-[10px] text-foreground"><Check className="size-3 text-success" />{flag}</li>)}</ul></div>
              <div><p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Flags disabled</p><ul className="space-y-1.5">{scenario.disabledFlags.map((flag) => <li key={flag} className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground"><Square className="size-3" />{flag}</li>)}</ul></div>
              <div><p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Expected result</p><p className="text-xs leading-5 text-foreground">{scenario.expected}</p></div>
            </div>
          </Panel>
        ))}
      </div>

      {latestRun ? (
        <Panel className="mt-4 border-primary/30 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3" role="status" aria-live="polite">
            <div><p className="text-[10px] uppercase tracking-[0.1em] text-primary">Simulation complete</p><p className="mt-1 font-mono text-xs text-foreground">{latestRun.name} · <span className={latestRun.result.status === "FAILED" ? "text-danger" : "text-success"}>{latestRun.result.status}</span>{latestRun.result.errorMessage ? ` · ${latestRun.result.errorMessage}` : " · Order completed successfully"}</p></div>
            <Button asChild size="sm" variant="ghost"><Link to="/results">Open verification log <ArrowRight /></Link></Button>
          </div>
        </Panel>
      ) : null}

      <div className="mt-4 flex items-center gap-2 text-[10px] text-muted-foreground"><FlaskConical className="size-3.5 text-primary" />Test runs use the deterministic FlagLens demo runner.</div>
    </AppShell>
  );
}