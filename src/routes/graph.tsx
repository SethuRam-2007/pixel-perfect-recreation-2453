import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, Minus, Plus, RotateCcw } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { analysisTotals, checkoutCalls, dependencyPath, flagFunctionMappings, sharedVariables } from "@/lib/flaglens-data";

export const Route = createFileRoute("/graph")({
  head: () => ({
    meta: [
      { title: "Dependency graph · FlagLens" },
      { name: "description", content: "Explore discovered feature-flag, function-call, and shared-variable dependencies." },
      { property: "og:title", content: "Dependency graph · FlagLens" },
      { property: "og:description", content: "Explore discovered feature-flag, function-call, and shared-variable dependencies." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DependencyGraphPage,
});

const graphNodes = [
  ...flagFunctionMappings.map((item) => ({
    id: item.flag,
    label: item.flag,
    kind: "Feature flag",
    detail: `Discovered in ${item.file}, connected to ${item.functionName}.`,
    file: item.file,
  })),
  ...flagFunctionMappings.map((item) => ({
    id: item.functionName,
    label: item.functionName,
    kind: "Function",
    detail: `Entry function for ${item.flag}.`,
    file: item.file,
  })),
  { id: "checkout()", label: "checkout()", kind: "Function", detail: "Calls charge(), place_order(), apply_discount(), and sync_inventory().", file: "sample application" },
  { id: "payment_token", label: "payment_token", kind: "Shared variable", detail: "Shared state between place_order() and charge().", file: "sample application" },
] as const;

const graphEdges = [
  ...flagFunctionMappings.map((item) => ({ from: item.flag, to: item.functionName, kind: "flag" as const })),
  ...checkoutCalls.map((functionName) => ({ from: "checkout()", to: functionName, kind: "call" as const })),
  { from: "checkout()", to: "apply_discount()", kind: "call" as const },
  { from: "checkout()", to: "sync_inventory()", kind: "call" as const },
  { from: "place_order()", to: "payment_token", kind: "shared" as const },
  { from: "payment_token", to: "charge()", kind: "shared" as const },
];

function DependencyGraphPage() {
  const [selectedId, setSelectedId] = useState<string>("payment_token");
  const [zoom, setZoom] = useState(1);
  const selectedNode = graphNodes.find((node) => node.id === selectedId) ?? graphNodes[0];

  if (!selectedNode) return null;

  return (
    <AppShell>
      <PageHeading eyebrow="Completed stage / dependency analysis" title="Dependency graph" description="Explore feature declarations, call relationships, and shared application state." />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Graph nodes", value: analysisTotals.graphNodes },
          { label: "Relationships", value: analysisTotals.graphRelationships },
          { label: "Functions", value: analysisTotals.discoveredFunctions },
          { label: "Analyzed files", value: analysisTotals.analyzedFiles },
        ].map((item) => <div key={item.label} className="border border-border bg-card px-4 py-3"><p className="text-[10px] text-muted-foreground">{item.label}</p><p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">{item.value}</p></div>)}
      </div>

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <SectionHeading title="Key dependency paths" detail={`${graphEdges.length} focal relationships · source-declared calls and shared state`} />
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label="Zoom out" title="Zoom out" onClick={() => setZoom((value) => Math.max(0.75, Math.round((value - 0.1) * 10) / 10))}><Minus /></Button>
            <span className="w-11 text-center font-mono text-[10px] text-muted-foreground">{Math.round(zoom * 100)}%</span>
            <Button size="icon" variant="ghost" aria-label="Zoom in" title="Zoom in" onClick={() => setZoom((value) => Math.min(1.2, Math.round((value + 0.1) * 10) / 10))}><Plus /></Button>
            <Button size="icon" variant="ghost" aria-label="Reset zoom" title="Reset zoom" onClick={() => setZoom(1)}><RotateCcw /></Button>
          </div>
        </div>

        <div className="overflow-auto p-4 sm:p-5">
          <div className="relative mx-auto h-[548px] min-w-[980px] origin-top-left transition-transform duration-200" style={{ transform: `scale(${zoom})`, width: `${100 / zoom}%` }}>
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 980 548" aria-hidden="true">
              <defs>
                <marker id="dependency-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" className="graph-arrow" /></marker>
                <marker id="shared-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" className="graph-arrow-shared" /></marker>
              </defs>
              <path d="M190 99 C285 99 300 94 390 94" className="graph-edge" markerEnd="url(#dependency-arrow)" />
              <path d="M190 213 C285 213 300 210 390 210" className="graph-edge" markerEnd="url(#dependency-arrow)" />
              <path d="M190 327 C285 327 300 326 390 326" className="graph-edge" markerEnd="url(#dependency-arrow)" />
              <path d="M190 441 C285 441 300 442 390 442" className="graph-edge" markerEnd="url(#dependency-arrow)" />
              <path d="M570 274 C628 245 648 96 774 96" className="graph-edge graph-edge-call" markerEnd="url(#dependency-arrow)" />
              <path d="M570 274 C656 262 660 210 774 210" className="graph-edge graph-edge-call" markerEnd="url(#dependency-arrow)" />
              <path d="M570 274 C656 286 660 326 774 326" className="graph-edge graph-edge-call" markerEnd="url(#dependency-arrow)" />
              <path d="M570 274 C628 306 648 442 774 442" className="graph-edge graph-edge-call" markerEnd="url(#dependency-arrow)" />
              <path d="M570 210 C614 190 618 150 676 150" className="graph-edge graph-edge-shared" markerEnd="url(#shared-arrow)" />
              <path d="M676 150 C630 130 610 94 562 94" className="graph-edge graph-edge-shared" markerEnd="url(#shared-arrow)" />
              <path d="M280 35H340" className="graph-legend-line" />
              <path d="M470 35H530" className="graph-legend-call" />
              <path d="M650 35H710" className="graph-legend-shared" />
            </svg>

            <div className="absolute left-2 top-7 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Feature flags</div>
            <div className="absolute left-[39%] top-7 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Entry functions</div>
            <div className="absolute left-[69%] top-7 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Shared state</div>
            <div className="absolute left-[79%] top-7 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">checkout() calls</div>

            {flagFunctionMappings.map((item, index) => {
              const y = 70 + index * 114;
              return <GraphNode key={item.flag} id={item.flag} label={item.flag} kind="flag" selected={selectedId === item.flag} onSelect={setSelectedId} className="left-2" style={{ top: y, width: 184 }} />;
            })}
            {flagFunctionMappings.map((item, index) => {
              const y = 70 + index * 114;
              return <GraphNode key={item.functionName} id={item.functionName} label={item.functionName} kind="function" selected={selectedId === item.functionName} onSelect={setSelectedId} className="left-[39%]" style={{ top: y, width: 180 }} />;
            })}
            <GraphNode id="checkout()" label="checkout()" kind="function" selected={selectedId === "checkout()"} onSelect={setSelectedId} className="left-[39%]" style={{ top: 250, width: 180 }} />
            <GraphNode id="payment_token" label="payment_token" kind="shared" selected={selectedId === "payment_token"} onSelect={setSelectedId} className="left-[69%]" style={{ top: 126, width: 132 }} />
            {flagFunctionMappings.map((item, index) => {
              const y = 70 + index * 114;
              return <GraphNode key={`${item.flag}-checkout-call`} id={`checkout-calls-${item.functionName}`} label={item.functionName} kind="call" selected={selectedId === "checkout()"} onSelect={() => setSelectedId("checkout()")} className="left-[79%]" style={{ top: y, width: 176 }} />;
            })}
          </div>
        </div>

        <div className="grid border-t border-border lg:grid-cols-[minmax(0,1fr)_330px]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[10px] text-muted-foreground sm:px-5">
            <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-primary" />Flag entry point</span>
            <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-muted-foreground" />checkout() calls</span>
            <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-warning" />Shared variable path</span>
            <span className="text-muted-foreground">Showing key dependencies from 34 analyzed relationships</span>
          </div>
          <aside className="border-t border-border bg-muted/20 p-4 lg:border-l lg:border-t-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Selected node · {selectedNode.kind}</p>
            <h2 className="mt-2 break-all font-mono text-xs font-semibold text-foreground">{selectedNode.label}</h2>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{selectedNode.detail}</p>
            <p className="mt-3 text-[10px] text-muted-foreground">Source: <span className="font-mono text-foreground">{selectedNode.file}</span></p>
          </aside>
        </div>
      </Panel>

      <Panel className="mt-4 p-5 sm:p-6">
        <SectionHeading title="Shared Variable Analysis" detail="Shared state detected by the completed dependency analysis" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
          <div className="border-l-2 border-warning bg-warning/5 px-4 py-3">
            <p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">Primary shared variable</p>
            <h3 className="mt-1 font-mono text-sm font-semibold text-foreground">payment_token</h3>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Shared state between order creation and payment processing.</p>
            <p className="mt-2 font-mono text-[11px] text-foreground">place_order() <span className="text-warning">↔</span> charge()</p>
          </div>
          <div>
            <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Other detected variables</p>
            <div className="flex flex-wrap gap-2">{sharedVariables.filter((variable) => variable.name !== "payment_token").map((variable) => <button key={variable.name} type="button" className="rounded-sm border border-border bg-background px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground" onClick={() => setSelectedId("payment_token")}>{variable.name}</button>)}</div>
          </div>
        </div>
        <div className="mt-5 border-t border-border pt-4"><Button asChild size="sm" variant="ghost" className="-ml-3 text-primary"><Link to="/risks">Continue to risk analysis <ArrowRight /></Link></Button></div>
      </Panel>
    </AppShell>
  );
}

function GraphNode({
  id,
  label,
  kind,
  selected,
  onSelect,
  className,
  style,
}: {
  id: string;
  label: string;
  kind: "flag" | "function" | "shared" | "call";
  selected: boolean;
  onSelect: (id: string) => void;
  className: string;
  style: React.CSSProperties;
}) {
  const emphasis = kind === "shared" ? "border-warning/50 bg-warning/10 text-foreground" : kind === "flag" ? "border-primary/35 text-foreground" : "border-border text-muted-foreground";
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => onSelect(id)}
      className={`absolute z-10 h-12 justify-start overflow-hidden text-ellipsis border bg-card px-2.5 text-left font-mono text-[10px] ${className} ${emphasis} ${selected ? "ring-1 ring-primary/60" : ""}`}
      style={style}
      aria-pressed={selected}
      title={label}
    >
      {kind === "shared" ? <span className="mr-1.5 size-1.5 shrink-0 rounded-full bg-warning" /> : kind === "flag" ? <span className="mr-1.5 size-1.5 shrink-0 rounded-full bg-primary" /> : null}
      {label}
    </Button>
  );
}