import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Boxes,
  CircleCheck,
  FlaskConical,
  GitBranch,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { MetricTile, PageHeading, Panel, RiskMeter, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { activity, dashboardMetrics, interactions } from "@/lib/flaglens-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Overview · FlagLens" },
      { name: "description", content: "Monitor discovered feature flags, risky interactions, and verified failures in FlagLens." },
      { property: "og:title", content: "Overview · FlagLens" },
      { property: "og:description", content: "Monitor discovered feature flags, risky interactions, and verified failures in FlagLens." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});

const metricIcons = {
  flag: Boxes,
  "git-branch": GitBranch,
  "triangle-alert": TriangleAlert,
  "flask-conical": FlaskConical,
  "circle-check": CircleCheck,
} as const;

function DashboardPage() {
  const highRisk = interactions.find((item) => item.score === 90);

  return (
    <AppShell>
      <PageHeading
        eyebrow="Control plane / overview"
        title="Feature flag health"
        description="A clear view of interaction risk across your production flags."
        actions={<Button asChild size="sm"><Link to="/risks">Review findings <ArrowRight className="size-3.5" /></Link></Button>}
      />

      <div className="mb-7 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {dashboardMetrics.map((metric, index) => (
          <MetricTile
            key={metric.label}
            {...metric}
            icon={metricIcons[metric.icon]}
            tone={index === 2 || index === 4 ? "danger" : index === 1 ? "warning" : index === 0 ? "primary" : "success"}
            {...(index === 0 ? { trend: "up" as const } : {})}
          />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
        <Panel className="p-5 sm:p-6">
          <SectionHeading title="Highest-risk interaction" detail="Verified against the current source snapshot" />
          {highRisk ? (
            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_180px] md:items-center">
              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <StatusPill status="High risk" />
                  <StatusPill status="Confirmed" />
                </div>
                <h3 className="break-words text-base font-semibold text-foreground">{highRisk.flags[0]} <span className="text-muted-foreground">×</span> {highRisk.flags[1]}</h3>
                <p className="mt-2 text-sm text-muted-foreground">Both flags converge in <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">{highRisk.sharedFunction}</code> and depend on the same payment state.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {highRisk.files.map((file) => <span className="rounded-sm border border-border px-2 py-1 font-mono text-[10px] text-muted-foreground" key={file}>{file}</span>)}
                </div>
                <Button asChild variant="ghost" size="sm" className="mt-5 -ml-3 text-primary"><Link to="/risks">Open evidence <ArrowRight /></Link></Button>
              </div>
              <div className="border-t border-border pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Risk score</span>
                  <span className="text-3xl font-semibold tabular-nums text-danger">{highRisk.score}</span>
                </div>
                <RiskMeter score={highRisk.score} />
                <p className="mt-3 text-[11px] leading-5 text-muted-foreground">Runtime failure reproduced: <span className="text-danger">Payment token missing</span></p>
              </div>
            </div>
          ) : null}
        </Panel>

        <Panel className="p-5 sm:p-6">
          <SectionHeading title="Analysis activity" detail="Latest run · main branch" action={<Activity className="size-4 text-muted-foreground" aria-hidden="true" />} />
          <ol className="space-y-4">
            {activity.map((item, index) => (
              <li className="relative flex gap-3" key={item.title}>
                {index < activity.length - 1 ? <span className="absolute left-[5px] top-3 h-full w-px bg-border" aria-hidden="true" /> : null}
                <span className={`relative mt-1.5 size-2.5 shrink-0 rounded-full ${item.tone === "danger" ? "bg-danger" : item.tone === "warning" ? "bg-warning" : item.tone === "success" ? "bg-success" : "bg-primary"}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                    <p className="text-xs font-medium text-foreground">{item.title}</p>
                    <time className="font-mono text-[10px] text-muted-foreground">{item.time}</time>
                  </div>
                  <p className="mt-1 break-words text-[11px] leading-5 text-muted-foreground">{item.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel className="p-5 sm:p-6">
          <SectionHeading title="Interaction risk profile" detail="Detected flag pairs by severity" />
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-xs"><span className="w-20 text-muted-foreground">High risk</span><div className="h-2 flex-1 rounded-full bg-muted"><div className="h-full w-1/2 rounded-full bg-danger" /></div><span className="w-5 text-right tabular-nums text-foreground">1</span></div>
            <div className="flex items-center gap-3 text-xs"><span className="w-20 text-muted-foreground">Elevated</span><div className="h-2 flex-1 rounded-full bg-muted"><div className="h-full w-0 rounded-full bg-warning" /></div><span className="w-5 text-right tabular-nums text-foreground">0</span></div>
            <div className="flex items-center gap-3 text-xs"><span className="w-20 text-muted-foreground">Safe</span><div className="h-2 flex-1 rounded-full bg-muted"><div className="h-full w-1/2 rounded-full bg-success" /></div><span className="w-5 text-right tabular-nums text-foreground">1</span></div>
          </div>
          <div className="mt-5 flex items-center gap-2 border-t border-border pt-4 text-[11px] text-muted-foreground"><ShieldAlert className="size-3.5 text-warning" /> One combination should be resolved before release.</div>
        </Panel>
        <Panel className="p-5 sm:p-6">
          <SectionHeading title="Suggested next steps" detail="Actions based on the latest analysis" />
          <div className="divide-y divide-border">
            <Link to="/tests" className="flex items-center justify-between gap-4 py-3 text-xs hover:text-primary"><span className="flex min-w-0 items-center gap-3"><span className="rounded-sm bg-primary/10 p-2 text-primary"><FlaskConical className="size-4" /></span><span><span className="block font-medium text-foreground">Run the generated interaction test</span><span className="mt-1 block text-muted-foreground">Confirm the payment-order conflict</span></span></span><ArrowRight className="size-4 shrink-0 text-muted-foreground" /></Link>
            <Link to="/graph" className="flex items-center justify-between gap-4 py-3 text-xs hover:text-primary"><span className="flex min-w-0 items-center gap-3"><span className="rounded-sm bg-warning/10 p-2 text-warning"><GitBranch className="size-4" /></span><span><span className="block font-medium text-foreground">Inspect the shared execution path</span><span className="mt-1 block text-muted-foreground">Trace process_order() dependencies</span></span></span><ArrowRight className="size-4 shrink-0 text-muted-foreground" /></Link>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}