import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Minus, Plus, RotateCcw } from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { PageHeading, Panel, SectionHeading, StatusPill } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { flags, interactions } from "@/lib/flaglens-data";

export const Route = createFileRoute("/graph")({
  head: () => ({
    meta: [
      { title: "Dependency map · FlagLens" },
      { name: "description", content: "Trace feature flag relationships through shared functions and source modules." },
      { property: "og:title", content: "Dependency map · FlagLens" },
      { property: "og:description", content: "Trace feature flag relationships through shared functions and source modules." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DependencyGraphPage,
});

const graphNodes = [
  { id: "NEW_PAYMENT", label: "NEW_PAYMENT", kind: "Feature flag", detail: "Activates the new gateway and contributes payment state to process_order()." },
  { id: "NEW_ORDER_FLOW", label: "NEW_ORDER_FLOW", kind: "Feature flag", detail: "Uses the same process_order() execution path as the payment gateway." },
  { id: "DISCOUNT_ENGINE", label: "DISCOUNT_ENGINE", kind: "Feature flag", detail: "Runs independently through pricing_service.py." },
  { id: "INVENTORY_SYNC", label: "INVENTORY_SYNC", kind: "Feature flag", detail: "Runs independently through inventory_service.py." },
  { id: "process_order()", label: "process_order()", kind: "Shared function", detail: "Both high-risk flags enter this function before payment validation." },
  { id: "payment_service()", label: "payment_service()", kind: "Function", detail: "Reads payment_token for the new payment gateway." },
  { id: "pricing_service()", label: "pricing_service()", kind: "Function", detail: "Calculates discounts without touching payment state." },
  { id: "inventory_service()", label: "inventory_service()", kind: "Function", detail: "Synchronizes stock independently of order payment." },
  { id: "order_service.py", label: "order_service.py", kind: "Module", detail: "Contains the shared order workflow and payment-token dependency." },
  { id: "payment_service.py", label: "payment_service.py", kind: "Module", detail: "Owns the payment gateway integration." },
  { id: "pricing_service.py", label: "pricing_service.py", kind: "Module", detail: "Contains the independent discount calculation path." },
  { id: "inventory_service.py", label: "inventory_service.py", kind: "Module", detail: "Contains the independent inventory synchronization path." },
] as const;

const functions = ["process_order()", "payment_service()", "inventory_service()", "pricing_service()"] as const;
const modules = ["order_service.py", "payment_service.py", "inventory_service.py", "pricing_service.py"] as const;

function DependencyGraphPage() {
  const [selectedId, setSelectedId] = useState<string>("process_order()");
  const [zoom, setZoom] = useState(1);
  const selectedNode = graphNodes.find((node) => node.id === selectedId) ?? graphNodes[0];
  const highRisk = interactions.find((item) => item.score === 90);

  if (!selectedNode) return null;

  return (
    <AppShell>
      <PageHeading eyebrow="Workspace / dependency analysis" title="Dependency map" description="Follow each flag through its shared function and source module." actions={<Button asChild size="sm" variant="outline"><Link to="/risks">Open risk findings <ArrowRight /></Link></Button>} />

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <SectionHeading title="Source relationship graph" detail="4 feature flags · 4 functions · 4 modules" />
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label="Zoom out" title="Zoom out" onClick={() => setZoom((value) => Math.max(0.75, Math.round((value - 0.1) * 10) / 10))}><Minus /></Button>
            <span className="w-11 text-center font-mono text-[10px] text-muted-foreground">{Math.round(zoom * 100)}%</span>
            <Button size="icon" variant="ghost" aria-label="Zoom in" title="Zoom in" onClick={() => setZoom((value) => Math.min(1.3, Math.round((value + 0.1) * 10) / 10))}><Plus /></Button>
            <Button size="icon" variant="ghost" aria-label="Reset zoom" title="Reset zoom" onClick={() => setZoom(1)}><RotateCcw /></Button>
          </div>
        </div>

        <div className="overflow-auto p-4 sm:p-5">
          <div className="relative h-[360px] min-w-[760px] origin-top-left transition-transform duration-200" style={{ transform: `scale(${zoom})`, width: `${100 / zoom}%` }}>
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 360" preserveAspectRatio="none" aria-hidden="true">
              <path d="M190 42 C275 42 310 43 394 43" className="graph-edge graph-edge-risk" />
              <path d="M190 130 C278 130 310 43 394 43" className="graph-edge graph-edge-risk" />
              <path d="M190 42 C275 42 310 130 394 130" className="graph-edge graph-edge-risk" />
              <path d="M450 43 C525 43 552 43 612 43" className="graph-edge graph-edge-risk" />
              <path d="M450 130 C525 130 552 130 612 130" className="graph-edge graph-edge-risk" />
              <path d="M190 218 C278 218 310 218 394 218" className="graph-edge" />
              <path d="M450 218 C525 218 552 218 612 218" className="graph-edge" />
              <path d="M190 306 C278 306 310 306 394 306" className="graph-edge" />
              <path d="M450 306 C525 306 552 306 612 306" className="graph-edge" />
            </svg>
            <div className="relative grid h-full grid-cols-[190px_220px_190px] justify-between">
              <div className="flex flex-col justify-between py-1">
                <p className="absolute -top-2 left-2 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Feature flags</p>
                {flags.map((flag) => <GraphNode key={flag.id} id={flag.id} label={flag.id} selectedId={selectedId} onSelect={setSelectedId} risk={flag.id === "NEW_PAYMENT" || flag.id === "NEW_ORDER_FLOW"} />)}
              </div>
              <div className="flex flex-col justify-between py-1">
                <p className="absolute -top-2 left-[38%] text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Functions</p>
                {functions.map((functionName) => <GraphNode key={functionName} id={functionName} label={functionName} selectedId={selectedId} onSelect={setSelectedId} risk={functionName === "process_order()" || functionName === "payment_service()"} />)}
              </div>
              <div className="flex flex-col justify-between py-1">
                <p className="absolute -top-2 left-[77%] text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Modules</p>
                {modules.map((moduleName) => <GraphNode key={moduleName} id={moduleName} label={moduleName} selectedId={selectedId} onSelect={setSelectedId} risk={moduleName === "order_service.py" || moduleName === "payment_service.py"} />)}
              </div>
            </div>
          </div>
        </div>
        <div className="grid border-t border-border md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[10px] text-muted-foreground sm:px-5">
            <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-danger" />Shared high-risk path</span>
            <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-primary" />Independent dependency</span>
            {highRisk ? <span className="flex items-center gap-2"><span className="font-semibold text-danger">90</span>interaction score</span> : null}
          </div>
          <aside className="border-t border-border bg-muted/20 p-4 md:border-l md:border-t-0">
            <div className="flex items-center justify-between gap-3"><span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Selected node</span>{selectedNode.kind === "Feature flag" ? <StatusPill status={selectedNode.id === "NEW_PAYMENT" || selectedNode.id === "NEW_ORDER_FLOW" ? "High risk" : "Safe"} /> : null}</div>
            <h2 className="mt-2 break-all font-mono text-xs font-semibold text-foreground">{selectedNode.label}</h2>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{selectedNode.detail}</p>
            <p className="mt-3 text-[10px] text-primary">{selectedNode.kind}</p>
          </aside>
        </div>
      </Panel>
    </AppShell>
  );
}

function GraphNode({
  id,
  label,
  selectedId,
  onSelect,
  risk,
}: {
  id: string;
  label: string;
  selectedId: string;
  onSelect: (id: string) => void;
  risk: boolean;
}) {
  const selected = id === selectedId;
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => onSelect(id)}
      className={`relative z-10 h-12 w-full justify-start overflow-hidden text-ellipsis border bg-card px-3 text-left font-mono text-[10px] ${selected ? "border-primary text-foreground ring-1 ring-primary/40" : risk ? "border-danger/30 text-foreground" : "border-border text-muted-foreground"}`}
      aria-pressed={selected}
    >
      <span className={`mr-1.5 size-1.5 shrink-0 rounded-full ${risk ? "bg-danger" : "bg-primary"}`} />{label}
    </Button>
  );
}