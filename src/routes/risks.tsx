import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronDown, FileCode2, GitBranch, ShieldAlert, Variable } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, RiskMeter, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { interactions } from "@/lib/flaglens-data";

export const Route = createFileRoute("/risks")({
  head: () => ({
    meta: [
      { title: "Risk findings · FlagLens" },
      { name: "description", content: "Review evidence, affected code, and risk scores for feature flag interactions." },
      { property: "og:title", content: "Risk findings · FlagLens" },
      { property: "og:description", content: "Review evidence, affected code, and risk scores for feature flag interactions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RiskAnalysisPage,
});

function RiskAnalysisPage() {
  return (
    <AppShell>
      <PageHeading eyebrow="Analysis / interaction risk" title="Risk findings" description="FlagLens identified one high-risk interaction and one safe combination." actions={<Button asChild size="sm"><Link to="/tests">View generated tests <ArrowRight /></Link></Button>} />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Panel className="flex items-center gap-3 p-4"><span className="rounded-sm bg-danger/10 p-2 text-danger"><ShieldAlert className="size-4" /></span><div><p className="text-[10px] text-muted-foreground">Highest score</p><p className="mt-1 text-base font-semibold text-foreground">90 <span className="text-xs font-normal text-muted-foreground">/ 100</span></p></div></Panel>
        <Panel className="flex items-center gap-3 p-4"><span className="rounded-sm bg-warning/10 p-2 text-warning"><GitBranch className="size-4" /></span><div><p className="text-[10px] text-muted-foreground">Flag pairs to review</p><p className="mt-1 text-base font-semibold text-foreground">1 <span className="text-xs font-normal text-muted-foreground">high risk</span></p></div></Panel>
        <Panel className="flex items-center gap-3 p-4"><span className="rounded-sm bg-success/10 p-2 text-success"><Check className="size-4" /></span><div><p className="text-[10px] text-muted-foreground">Safe combinations</p><p className="mt-1 text-base font-semibold text-foreground">1 <span className="text-xs font-normal text-muted-foreground">verified</span></p></div></Panel>
      </div>

      <div className="space-y-4">
        {interactions.map((interaction) => {
          const highRisk = interaction.score >= 80;
          return (
            <Panel key={interaction.id} className="overflow-hidden">
              <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_230px] lg:items-center">
                <div className="min-w-0">
                  <div className="mb-3 flex flex-wrap items-center gap-2"><StatusPill status={highRisk ? "High risk" : "Safe"} />{highRisk ? <StatusPill status="Confirmed" /> : null}</div>
                  <h2 className="break-words text-base font-semibold text-foreground">{interaction.flags[0]} <span className="text-muted-foreground">+</span> {interaction.flags[1]}</h2>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">{highRisk ? <>Both flags influence <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">{interaction.sharedFunction}</code> and share runtime state.</> : "No shared execution path or state was found between these flags."}</p>
                </div>
                <div className="border-t border-border pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0"><RiskMeter score={interaction.score} /></div>
              </div>
              <details className="group border-t border-border">
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-accent/30 sm:px-6 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2 font-medium text-foreground"><FileCode2 className="size-3.5 text-primary" />Technical evidence <span className="text-muted-foreground">· {interaction.reasons.length} signals</span></span>
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="grid gap-5 border-t border-border bg-muted/15 px-5 py-4 sm:grid-cols-2 sm:px-6">
                  <div>
                    <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Evidence signals</p>
                    <ul className="space-y-2.5">{interaction.reasons.map((reason) => <li className="flex gap-2 text-xs leading-5 text-muted-foreground" key={reason}><span className={`mt-1 size-1.5 shrink-0 rounded-full ${highRisk ? "bg-danger" : "bg-success"}`} /><span>{reason}</span></li>)}</ul>
                    {highRisk && interaction.sharedState ? <p className="mt-4 flex items-center gap-2 rounded-sm border border-danger/20 bg-danger/5 px-3 py-2 font-mono text-[11px] text-danger"><Variable className="size-3.5" />{interaction.sharedState}</p> : null}
                  </div>
                  <div>
                    <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Affected files</p>
                    <ul className="space-y-2">{interaction.files.map((file) => <li className="flex items-center gap-2 font-mono text-[11px] text-foreground" key={file}><FileCode2 className="size-3.5 text-muted-foreground" />{file}</li>)}</ul>
                    {highRisk ? <div className="mt-5 border-t border-border pt-4"><p className="text-[10px] text-muted-foreground">Verification</p><p className="mt-1 text-xs text-danger">RuntimeError · Payment token missing</p></div> : null}
                  </div>
                </div>
              </details>
            </Panel>
          );
        })}
      </div>
      <Panel className="mt-4 flex flex-wrap items-center justify-between gap-4 p-4">
        <div><p className="text-xs font-medium text-foreground">Recommendation</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Refactor payment validation into an isolated workflow before enabling both flags together.</p></div>
        <Button asChild variant="outline" size="sm"><Link to="/explain">Why was this flagged? <ArrowRight /></Link></Button>
      </Panel>
    </AppShell>
  );
}