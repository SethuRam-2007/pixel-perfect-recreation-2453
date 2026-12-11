import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Braces, FileCode2, Search } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { flags } from "@/lib/flaglens-data";

export const Route = createFileRoute("/flags")({
  head: () => ({
    meta: [
      { title: "Feature discovery · FlagLens" },
      { name: "description", content: "Inspect the sample application's discovered feature flags, entry functions, and source files." },
      { property: "og:title", content: "Feature discovery · FlagLens" },
      { property: "og:description", content: "Inspect the sample application's discovered feature flags, entry functions, and source files." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FeatureDiscoveryPage,
});

function FeatureDiscoveryPage() {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const discoveredFlags = flags.filter((flag) => `${flag.id} ${flag.file} ${flag.entryFunction}`.toLowerCase().includes(normalizedQuery));

  return (
    <AppShell>
      <PageHeading eyebrow="Completed stage / feature discovery" title="Discovered source artifacts" description="Feature flags mapped to their entry functions and source files in the sample application." actions={<Button asChild size="sm" variant="outline"><Link to="/graph"><Braces />View dependency graph</Link></Button>} />

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border p-4 sm:p-5">
          <SectionHeading title="Feature declarations" detail={`${discoveredFlags.length} of ${flags.length} discovered flags`} />
          <label className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search flags or source" aria-label="Search discovered flags" className="h-9 pl-9 text-xs" />
          </label>
        </div>
        <div className="divide-y divide-border">
          {discoveredFlags.map((flag, index) => (
            <div className="grid gap-4 px-4 py-4 sm:grid-cols-[48px_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.8fr)] sm:items-center sm:px-5" key={flag.id}>
              <span className="flex size-9 items-center justify-center rounded-sm border border-border bg-muted/40 font-mono text-[10px] text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
              <div className="min-w-0"><p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Feature flag</p><code className="mt-1 block break-words font-mono text-xs font-semibold text-foreground">{flag.id}</code></div>
              <div className="min-w-0"><p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Entry function</p><p className="mt-1 break-words font-mono text-xs text-primary">{flag.entryFunction}</p></div>
              <div className="min-w-0"><p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Source file</p><p className="mt-1 flex items-center gap-1.5 break-words font-mono text-xs text-foreground"><FileCode2 className="size-3.5 shrink-0 text-muted-foreground" />{flag.file}</p></div>
            </div>
          ))}
          {discoveredFlags.length === 0 ? <p className="px-5 py-12 text-center text-sm text-muted-foreground">No discovered flags or source files match “{query}”.</p> : null}
        </div>
      </Panel>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground">
        <span>Discovery complete · Source-level feature declarations</span>
        <Link to="/graph" className="inline-flex items-center gap-1.5 font-medium text-primary">Continue to dependency analysis <ArrowRight className="size-3.5" /></Link>
      </div>
    </AppShell>
  );
}