import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Code2, Search } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { flags, interactions } from "@/lib/flaglens-data";

export const Route = createFileRoute("/flags")({
  head: () => ({
    meta: [
      { title: "Feature flags · FlagLens" },
      { name: "description", content: "Search discovered feature flags, owners, usage counts, and source references." },
      { property: "og:title", content: "Feature flags · FlagLens" },
      { property: "og:description", content: "Search discovered feature flags, owners, usage counts, and source references." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FlagDiscoveryPage,
});

function FlagDiscoveryPage() {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const filteredFlags = flags.filter((flag) =>
    [flag.id, flag.purpose, flag.owner, ...flag.files, ...flag.functions]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery),
  );

  return (
    <AppShell>
      <PageHeading
        eyebrow="Workspace / source inventory"
        title="Feature flag discovery"
        description="Four production flags mapped to their owning teams and source references."
        actions={<Button asChild variant="outline" size="sm"><Link to="/graph"><Code2 />View dependency map</Link></Button>}
      />

      <Panel className="mb-5 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div><p className="text-[11px] text-muted-foreground">Source scan</p><p className="mt-1 text-sm font-medium text-foreground">checkout-platform</p></div>
          <div><p className="text-[11px] text-muted-foreground">Flags discovered</p><p className="mt-1 text-sm font-medium text-foreground">4 <span className="text-xs font-normal text-muted-foreground">across 6 references</span></p></div>
          <div><p className="text-[11px] text-muted-foreground">Current environment</p><p className="mt-1 flex items-center gap-2 text-sm font-medium text-foreground"><span className="size-2 rounded-full bg-success" />Production</p></div>
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border p-4 sm:p-5">
          <SectionHeading title="Discovered flags" detail="Source references from the latest analysis" />
          <label className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search flags or files" aria-label="Search feature flags" className="h-9 pl-9 text-xs" />
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-muted/40 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              <tr><th className="px-5 py-3 font-medium">Flag</th><th className="px-5 py-3 font-medium">Purpose</th><th className="px-5 py-3 font-medium">Source references</th><th className="px-5 py-3 font-medium">Usage</th><th className="px-5 py-3 font-medium">Owner</th><th className="px-5 py-3 font-medium">Risk</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredFlags.map((flag) => {
                const hasRisk = interactions.some((item) => item.score >= 80 && item.flags.some((interactionFlag) => interactionFlag === flag.id));
                return (
                  <tr key={flag.id} className="align-top hover:bg-accent/30">
                    <td className="px-5 py-4"><code className="font-mono text-xs font-semibold text-foreground">{flag.id}</code><p className="mt-1 text-[10px] text-muted-foreground">{flag.environment}</p></td>
                    <td className="max-w-[220px] px-5 py-4 text-xs leading-5 text-muted-foreground">{flag.purpose}</td>
                    <td className="px-5 py-4"><div className="flex max-w-[240px] flex-wrap gap-1.5">{flag.files.map((file) => <span key={file} className="rounded-sm border border-border bg-background px-2 py-1 font-mono text-[10px] text-muted-foreground">{file}</span>)}</div><p className="mt-2 text-[10px] text-muted-foreground">Functions: {flag.functions.join(", ")}</p></td>
                    <td className="px-5 py-4 text-xs tabular-nums text-foreground">{flag.usageCount} <span className="text-muted-foreground">refs</span></td>
                    <td className="px-5 py-4 text-xs text-muted-foreground">{flag.owner}</td>
                    <td className="px-5 py-4">{hasRisk ? <StatusPill status="High risk" /> : <StatusPill status="Safe" />}</td>
                  </tr>
                );
              })}
              {filteredFlags.length === 0 ? <tr><td className="px-5 py-12 text-center text-sm text-muted-foreground" colSpan={6}>No feature flags or source files match “{query}”.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground">
        <span>Showing {filteredFlags.length} of {flags.length} flags</span>
        <Link to="/risks" className="inline-flex items-center gap-1.5 font-medium text-primary">Review detected interactions <ArrowRight className="size-3.5" /></Link>
      </div>
    </AppShell>
  );
}