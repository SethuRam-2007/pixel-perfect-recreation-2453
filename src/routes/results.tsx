import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Clock3, FileCode2, Terminal } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { runScenario } from "@/lib/flaglens-data";

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Verification log · FlagLens" },
      { name: "description", content: "Inspect the reproduced payment-token failure and its verification evidence." },
      { property: "og:title", content: "Verification log · FlagLens" },
      { property: "og:description", content: "Inspect the reproduced payment-token failure and its verification evidence." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VerificationResultsPage,
});

function VerificationResultsPage() {
  const result = runScenario(["NEW_PAYMENT", "NEW_ORDER_FLOW"]);

  return (
    <AppShell>
      <PageHeading eyebrow="Analysis / verification run" title="Verification log" description="A deterministic demo run confirms the predicted failure in the combined payment and order flow." actions={<Button asChild size="sm" variant="outline"><Link to="/tests"><ArrowLeft />Back to tests</Link></Button>} />

      <Panel className="mb-4 overflow-hidden border-danger/30">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-danger/20 bg-danger/5 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3"><span className="rounded-sm bg-danger/10 p-2 text-danger"><CircleAlert className="size-5" /></span><div><p className="text-[10px] uppercase tracking-[0.1em] text-danger">Execution status</p><h2 className="mt-1 text-base font-semibold text-foreground">{result.status} <span className="font-normal text-muted-foreground">· {result.errorName}</span></h2></div></div>
          <div className="flex items-center gap-2"><StatusPill status="Confirmed" /><StatusPill status="High risk" /></div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-3 sm:px-6">
          <div><p className="text-[10px] text-muted-foreground">Test</p><p className="mt-1 break-all font-mono text-xs text-foreground">test_payment_order_conflict()</p></div>
          <div><p className="text-[10px] text-muted-foreground">Prediction</p><p className="mt-1 text-xs font-medium text-danger">{result.classification} · {result.riskScore}/100</p></div>
          <div><p className="text-[10px] text-muted-foreground">Verification</p><p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-success"><Check className="size-3.5" />{result.verification}</p></div>
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5"><SectionHeading title="Execution output" detail="FlagLens deterministic demo runner" /><Terminal className="size-4 text-muted-foreground" /></div>
          <div className="overflow-x-auto bg-background px-4 py-4 sm:px-5">
            <pre className="min-w-[420px] whitespace-pre-wrap font-mono text-[11px] leading-6"><span className="text-muted-foreground">$ </span><span className="text-primary">pytest -q test_payment_order_conflict.py</span>{"\n"}<span className="text-muted-foreground">[ RUN      ]</span> test_payment_order_conflict{ "\n"}<span className="text-muted-foreground">[ FLAGS    ]</span> NEW_PAYMENT=on, NEW_ORDER_FLOW=on{ "\n"}<span className="text-danger">[  FAILED  ]</span> {result.errorName}: {result.errorMessage}{"\n"}<span className="text-muted-foreground">  at </span><span className="text-foreground">process_order()</span><span className="text-muted-foreground"> in order_service.py:84</span>{"\n"}<span className="text-muted-foreground">  payment_token was not initialized before validation</span>{"\n"}<span className="text-danger">1 failed · 0 passed · 0 skipped</span></pre>
          </div>
          <div className="flex items-center gap-2 border-t border-border px-4 py-3 text-[10px] text-muted-foreground sm:px-5"><Clock3 className="size-3.5" />Completed in 0.42s <span className="text-border">·</span> Simulated verification output</div>
        </Panel>
        <Panel className="p-5 sm:p-6">
          <SectionHeading title="Failure evidence" detail="Matched prediction to observed output" />
          <div className="space-y-4">
            <EvidenceRow label="Missing state" value="payment_token" icon={<CircleAlert className="size-4 text-danger" />} />
            <EvidenceRow label="Failure function" value="process_order()" icon={<FileCode2 className="size-4 text-primary" />} />
            <EvidenceRow label="Affected module" value="order_service.py" icon={<FileCode2 className="size-4 text-muted-foreground" />} />
            <EvidenceRow label="Predicted risk" value={`${result.riskScore} / 100 · High`} icon={<Check className="size-4 text-success" />} />
          </div>
          <div className="mt-5 border-t border-border pt-4"><p className="text-[10px] text-muted-foreground">Recommended action</p><p className="mt-1 text-xs leading-5 text-foreground">Isolate payment validation before enabling the new order flow.</p></div>
          <Button asChild variant="ghost" size="sm" className="mt-4 -ml-3 text-primary"><Link to="/explain">Read the explanation <ArrowRight /></Link></Button>
        </Panel>
      </div>
    </AppShell>
  );
}

function EvidenceRow({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <div className="flex items-start gap-3"><span className="mt-0.5">{icon}</span><div className="min-w-0"><p className="text-[10px] text-muted-foreground">{label}</p><p className="mt-1 break-words font-mono text-xs text-foreground">{value}</p></div></div>;
}