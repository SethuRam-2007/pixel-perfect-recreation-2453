import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, CircleAlert, Code2, GitBranch, Lightbulb, Variable } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { interactions } from "@/lib/flaglens-data";

export const Route = createFileRoute("/explain")({
  head: () => ({
    meta: [
      { title: "Explainability · FlagLens" },
      { name: "description", content: "Understand the code evidence behind the NEW_PAYMENT and NEW_ORDER_FLOW risk finding." },
      { property: "og:title", content: "Explainability · FlagLens" },
      { property: "og:description", content: "Understand the code evidence behind the NEW_PAYMENT and NEW_ORDER_FLOW risk finding." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ExplainabilityPage,
});

function ExplainabilityPage() {
  const finding = interactions.find((item) => item.score === 90);
  if (!finding) return null;

  const signals = [
    { title: "Shared execution path", detail: "Both flags enter process_order() before the payment check.", icon: GitBranch },
    { title: "Shared state variable", detail: "The new payment path reads payment_token, which is not initialized by the order-flow branch.", icon: Variable },
    { title: "Conditional dependency", detail: "When both flags are enabled, order creation reaches payment validation without a token.", icon: Code2 },
    { title: "Failure reproduced", detail: "The generated test returned RuntimeError: Payment token missing.", icon: CircleAlert },
  ];

  return (
    <AppShell>
      <PageHeading eyebrow="Analysis / explainability" title="Why this interaction was flagged" description="A readable trace from the two enabled flags to the verified runtime failure." actions={<Button asChild variant="outline" size="sm"><Link to="/results">View verification log <ArrowRight /></Link></Button>} />

      <Panel className="mb-4 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-danger/5 p-5 sm:p-6">
          <div><div className="mb-3 flex flex-wrap gap-2"><StatusPill status="High risk" /><StatusPill status="Confirmed" /></div><h2 className="break-words text-base font-semibold text-foreground">{finding.flags[0]} <span className="text-muted-foreground">+</span> {finding.flags[1]}</h2><p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">Both feature flags influence <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">{finding.sharedFunction}</code>, creating a shared path into payment validation.</p></div>
          <div className="min-w-[110px] border-l border-danger/20 pl-4"><p className="text-[10px] text-muted-foreground">Risk score</p><p className="mt-1 text-3xl font-semibold tabular-nums text-danger">{finding.score}<span className="text-xs font-normal text-muted-foreground"> / 100</span></p></div>
        </div>
        <div className="grid divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          {signals.map((signal, index) => {
            const Icon = signal.icon;
            return <div className="flex gap-3 p-5" key={signal.title}><span className={`flex size-8 shrink-0 items-center justify-center rounded-sm ${index === 3 ? "bg-danger/10 text-danger" : "bg-primary/10 text-primary"}`}><Icon className="size-4" /></span><div><h3 className="text-xs font-semibold text-foreground">{signal.title}</h3><p className="mt-1 text-[11px] leading-5 text-muted-foreground">{signal.detail}</p></div></div>;
          })}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.7fr)]">
        <Panel className="p-5 sm:p-6">
          <SectionHeading title="Evidence confidence" detail="Strength of the signals supporting this finding" />
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-primary/20 bg-primary/5 p-4"><div><p className="text-[10px] text-muted-foreground">Overall confidence</p><p className="mt-1 text-sm font-semibold text-primary">High · 4 supporting signals</p></div><div className="flex gap-1" aria-label="Four of four evidence signals support this finding">{signals.map((signal) => <span className="size-2 rounded-full bg-primary" key={signal.title} />)}</div></div>
          <div className="space-y-3">{signals.map((signal, index) => <div className="flex items-center justify-between gap-3 text-xs" key={signal.title}><span className="text-muted-foreground">{signal.title}</span><span className="flex items-center gap-1.5 font-medium text-success"><Check className="size-3.5" />Supported</span><span className="hidden w-20 text-right text-[10px] text-muted-foreground sm:inline">Signal {index + 1}</span></div>)}</div>
        </Panel>
        <Panel className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2"><Lightbulb className="size-4 text-warning" /><h2 className="text-sm font-semibold text-foreground">Recommended action</h2></div>
          <p className="text-sm leading-6 text-foreground">Refactor payment validation into an isolated workflow before enabling both flags together.</p>
          <div className="mt-4 border-t border-border pt-4"><p className="text-[10px] text-muted-foreground">Affected files</p><ul className="mt-2 space-y-2">{finding.files.map((file) => <li className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground" key={file}><Code2 className="size-3.5" />{file}</li>)}</ul></div>
          <Button asChild size="sm" className="mt-5 w-full"><Link to="/graph">Inspect the dependency path <ArrowRight /></Link></Button>
        </Panel>
      </div>
    </AppShell>
  );
}