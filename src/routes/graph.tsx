import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Minus, Plus, RotateCcw } from "lucide-react";

import { AnalysisActionButtons } from "@/components/flaglens/analysis-actions";
import { AppShell } from "@/components/flaglens/app-shell";
import { AsyncJobStatusPanel } from "@/components/flaglens/async-job-panel";
import { useProjectContext } from "@/components/flaglens/project-context";
import {
  EmptyPanel,
  ErrorPanel,
  LoadingPanel,
  NoProjectSelectedPanel,
} from "@/components/flaglens/state-panels";
import { PageHeading, Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAsyncAnalysisJob } from "@/hooks/use-async-analysis-job";
import { useAnalyzeMutation, useGraphQuery } from "@/hooks/use-flaglens";
import type { GraphEdge, GraphNode, SharedVariable } from "@/lib/flaglens-types";

export const Route = createFileRoute("/graph")({
  head: () => ({
    meta: [
      { title: "Dependency graph · FlagLens" },
      {
        name: "description",
        content:
          "Explore live feature-flag, function-call, file, and shared-variable dependencies from GET /graph.",
      },
      { property: "og:title", content: "Dependency graph · FlagLens" },
      {
        property: "og:description",
        content:
          "Explore live feature-flag, function-call, file, and shared-variable dependencies from GET /graph.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DependencyGraphPage,
});

type SelectionItem =
  | {
      type: "node";
      id: string;
      kind: string;
      label: string;
      file?: string;
    }
  | {
      type: "shared";
      id: string;
      kind: "Shared variable";
      label: string;
      variable: SharedVariable;
    };

function DependencyGraphPage() {
  const { selectedProjectId, selectedProject, hasSelectedProject, selectSampleProject } =
    useProjectContext();
  const graphQuery = useGraphQuery();
  const analyzeMutation = useAnalyzeMutation();
  const asyncJob = useAsyncAnalysisJob();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [nodeKindFilter, setNodeKindFilter] = useState<"all" | "flag" | "function" | "file">("all");
  const [edgeRelationFilter, setEdgeRelationFilter] = useState<
    "all" | "checks" | "calls" | "dispatches_async" | "defined_in"
  >("all");

  useEffect(() => {
    setSelectedId(null);
    setZoom(1);
    setNodeKindFilter("all");
    setEdgeRelationFilter("all");
  }, [selectedProjectId]);

  const graph = hasSelectedProject ? graphQuery.data : null;

  const derived = useMemo(() => {
    if (!graph) return null;

    const nodesById = new Map<string, GraphNode>();
    for (const node of graph.nodes) {
      nodesById.set(node.id, node);
    }

    const flagNodes = graph.nodes.filter((n) => n.kind === "flag");
    const functionNodes = graph.nodes.filter((n) => n.kind === "function");
    const fileNodes = graph.nodes.filter((n) => n.kind === "file");

    const checkEdges = graph.edges.filter((e) => e.relation === "checks");
    const callEdges = graph.edges.filter((e) => e.relation === "calls");
    const asyncDispatchEdges = graph.edges.filter((e) => e.relation === "dispatches_async");

    const flagEntryPairs = checkEdges
      .map((edge) => ({
        flag: nodesById.get(edge.source),
        fn: nodesById.get(edge.target),
      }))
      .filter((pair): pair is { flag: GraphNode; fn: GraphNode } => Boolean(pair.flag && pair.fn));

    const entryFnIds = new Set(flagEntryPairs.map((pair) => pair.fn.id));
    const callerCounts = new Map<string, number>();
    for (const edge of callEdges) {
      if (entryFnIds.has(edge.target)) {
        callerCounts.set(edge.source, (callerCounts.get(edge.source) ?? 0) + 1);
      }
    }
    const orchestratorIds = Array.from(callerCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);
    const primaryOrchestrator = orchestratorIds[0] ? nodesById.get(orchestratorIds[0]) : undefined;

    const flaggedFnKeys = new Set(
      flagEntryPairs.map((pair) => `${pair.fn.file ?? ""}:${pair.fn.label}`),
    );
    const sharedWithFlags = graph.shared_variables.filter((variable) =>
      variable.functions.some((fn) => flaggedFnKeys.has(`${fn.file}:${fn.name}`)),
    );

    const primarySharedVar = sharedWithFlags[0] ?? graph.shared_variables[0];

    return {
      nodesById,
      flagNodes,
      functionNodes,
      fileNodes,
      checkEdges,
      callEdges,
      asyncDispatchEdges,
      flagEntryPairs,
      primaryOrchestrator,
      sharedWithFlags,
      primarySharedVar,
    };
  }, [graph]);

  const activeSelection: SelectionItem | null = useMemo(() => {
    if (!graph || !derived) return null;
    const effectiveId =
      selectedId ??
      (derived.primarySharedVar
        ? `shared:${derived.primarySharedVar.name}`
        : (graph.nodes[0]?.id ?? null));

    if (!effectiveId) return null;

    if (effectiveId.startsWith("shared:")) {
      const varName = effectiveId.slice("shared:".length);
      const variable = graph.shared_variables.find((item) => item.name === varName);
      if (variable) {
        return {
          type: "shared",
          id: effectiveId,
          kind: "Shared variable",
          label: variable.name,
          variable,
        };
      }
    }

    const node = derived.nodesById.get(effectiveId);
    if (node) {
      return {
        type: "node",
        id: node.id,
        kind:
          node.kind === "flag" ? "Feature flag" : node.kind === "function" ? "Function" : "File",
        label: node.kind === "function" ? `${node.label}()` : node.label,
        ...(node.file ? { file: node.file } : {}),
      };
    }

    return null;
  }, [graph, derived, selectedId]);

  const selectedIncoming: GraphEdge[] = useMemo(() => {
    if (!graph || !activeSelection || activeSelection.type !== "node") return [];
    return graph.edges.filter((edge) => edge.target === activeSelection.id);
  }, [graph, activeSelection]);

  const selectedOutgoing: GraphEdge[] = useMemo(() => {
    if (!graph || !activeSelection || activeSelection.type !== "node") return [];
    return graph.edges.filter((edge) => edge.source === activeSelection.id);
  }, [graph, activeSelection]);

  const filteredNodes = useMemo(() => {
    if (!graph) return [];
    if (nodeKindFilter === "all") return graph.nodes;
    return graph.nodes.filter((node) => node.kind === nodeKindFilter);
  }, [graph, nodeKindFilter]);

  const filteredEdges = useMemo(() => {
    if (!graph) return [];
    if (edgeRelationFilter === "all") return graph.edges;
    return graph.edges.filter((edge) => edge.relation === edgeRelationFilter);
  }, [graph, edgeRelationFilter]);

  return (
    <AppShell>
      <PageHeading
        eyebrow={`Stage 2 / dependency analysis · ${selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}`}
        title="Dependency graph"
        description="Explore actual feature flags, function call paths, source files, and shared variables returned by GET /graph."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AnalysisActionButtons
              selectedProjectId={selectedProjectId}
              analyzeMutation={analyzeMutation}
              asyncJob={asyncJob}
              syncLabel="Rebuild Graph"
            />
          </div>
        }
      />

      {hasSelectedProject ? (
        <AsyncJobStatusPanel
          controller={asyncJob}
          projectName={selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}
          onRetry={() => {
            if (selectedProjectId) {
              void asyncJob.startAsyncAnalysis(selectedProjectId);
            }
          }}
        />
      ) : null}

      {analyzeMutation.isError && hasSelectedProject ? (
        <div className="mb-4">
          <ErrorPanel
            title="Project analysis failed"
            error={analyzeMutation.error}
            onRetry={() => {
              if (selectedProjectId) {
                analyzeMutation.mutate({ projectId: selectedProjectId });
              }
            }}
            isRetrying={analyzeMutation.isPending}
          />
        </div>
      ) : null}

      {!hasSelectedProject ? (
        <NoProjectSelectedPanel showWorkspaceLink onLoadSample={selectSampleProject} />
      ) : graphQuery.isLoading ? (
        <LoadingPanel title="Fetching dependency graph from GET /graph..." rows={5} />
      ) : graphQuery.isError ? (
        <ErrorPanel
          title="Unable to load dependency graph"
          error={graphQuery.error}
          onRetry={() => void graphQuery.refetch()}
          isRetrying={graphQuery.isFetching}
        />
      ) : !graph || !derived || graph.nodes.length === 0 ? (
        <EmptyPanel
          title="Dependency graph is not built yet"
          description="Run Analyze Project or Analyze Async to extract AST nodes, call edges, and shared variable mappings for the selected project."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <AnalysisActionButtons
                selectedProjectId={selectedProjectId}
                analyzeMutation={analyzeMutation}
                asyncJob={asyncJob}
                syncVariant="default"
              />
            </div>
          }
        />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              { label: "Graph nodes", value: graph.nodes.length },
              { label: "Relationships", value: graph.edges.length },
              { label: "Functions", value: derived.functionNodes.length },
              { label: "Analyzed files", value: derived.fileNodes.length },
              { label: "Shared variables", value: graph.shared_variables.length },
            ].map((item) => (
              <div key={item.label} className="border border-border bg-card px-4 py-3">
                <p className="text-[10px] text-muted-foreground">{item.label}</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
              <SectionHeading
                title="Live flag & call topology"
                detail={`${graph.nodes.length} nodes · ${graph.edges.length} relationships · ${graph.shared_variables.length} shared variables`}
              />
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Zoom out"
                  title="Zoom out"
                  onClick={() =>
                    setZoom((value) => Math.max(0.75, Math.round((value - 0.1) * 10) / 10))
                  }
                >
                  <Minus />
                </Button>
                <span className="w-11 text-center font-mono text-[10px] text-muted-foreground">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Zoom in"
                  title="Zoom in"
                  onClick={() =>
                    setZoom((value) => Math.min(1.2, Math.round((value + 0.1) * 10) / 10))
                  }
                >
                  <Plus />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Reset zoom"
                  title="Reset zoom"
                  onClick={() => setZoom(1)}
                >
                  <RotateCcw />
                </Button>
              </div>
            </div>

            {derived.flagEntryPairs.length > 0 ? (
              <LiveGraphCanvas
                derived={derived}
                sharedVariables={graph.shared_variables}
                selectedId={activeSelection?.id ?? ""}
                onSelect={setSelectedId}
                zoom={zoom}
              />
            ) : (
              <div className="px-5 py-10 text-center text-xs text-muted-foreground">
                No flag-to-function (`checks`) edges were found in this project. Inspect all{" "}
                {graph.nodes.length} nodes and {graph.edges.length} call/file relationships below.
              </div>
            )}

            <div className="grid border-t border-border lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[10px] text-muted-foreground sm:px-5">
                <span className="flex items-center gap-2">
                  <i className="size-2 rounded-full bg-primary" />
                  Flag → function (`checks`)
                </span>
                <span className="flex items-center gap-2">
                  <i className="size-2 rounded-full bg-muted-foreground" />
                  Orchestrator (`calls`)
                </span>
                <span className="flex items-center gap-2">
                  <i className="h-0.5 w-3.5 border-t-2 border-dashed border-chart-5" />
                  Async dispatch (`dispatches_async`, order not guaranteed)
                </span>
                <span className="flex items-center gap-2">
                  <i className="size-2 rounded-full bg-warning" />
                  Shared variable path
                </span>
                <span className="text-muted-foreground">
                  Showing focal topology from {graph.edges.length} analyzed relationships
                </span>
              </div>

              <aside className="border-t border-border bg-muted/20 p-4 lg:border-l lg:border-t-0">
                {activeSelection ? (
                  <>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      Selected · {activeSelection.kind}
                    </p>
                    <h2 className="mt-2 break-all font-mono text-xs font-semibold text-foreground">
                      {activeSelection.label}
                    </h2>
                    {activeSelection.type === "shared" ? (
                      <div className="mt-2 space-y-2 text-[11px] text-muted-foreground">
                        <p>Used across {activeSelection.variable.functions.length} functions:</p>
                        <ul className="space-y-1 font-mono text-[10px] text-foreground">
                          {activeSelection.variable.functions.map((fn) => (
                            <li key={`${fn.file}:${fn.name}`}>
                              {fn.name}() · {fn.file}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2 text-[11px] text-muted-foreground">
                        {activeSelection.file ? (
                          <p>
                            Source:{" "}
                            <span className="font-mono text-foreground">
                              {activeSelection.file}
                            </span>
                          </p>
                        ) : null}
                        <p>
                          Incoming edges: {selectedIncoming.length} · Outgoing edges:{" "}
                          {selectedOutgoing.length}
                        </p>
                        {selectedOutgoing.length > 0 ? (
                          <div className="space-y-1 pt-1">
                            <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                              Outgoing
                            </p>
                            {selectedOutgoing.slice(0, 5).map((edge) => (
                              <p
                                key={`${edge.source}:${edge.relation}:${edge.target}`}
                                className="truncate font-mono text-[10px] text-foreground"
                              >
                                {edge.relation} →{" "}
                                {derived.nodesById.get(edge.target)?.label ?? edge.target}
                              </p>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </>
                ) : null}
              </aside>
            </div>
          </Panel>

          <Panel className="mt-4 p-5 sm:p-6">
            <SectionHeading
              title="Shared Variable Analysis"
              detail={`${graph.shared_variables.length} shared symbols detected by GET /graph`}
            />
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              {derived.primarySharedVar ? (
                <div className="border-l-2 border-warning bg-warning/5 px-4 py-3">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                    Primary shared variable
                  </p>
                  <h3 className="mt-1 font-mono text-sm font-semibold text-foreground">
                    {derived.primarySharedVar.name}
                  </h3>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    Shared across {derived.primarySharedVar.functions.length} functions in the
                    dependency graph.
                  </p>
                  <p className="mt-2 font-mono text-[11px] text-foreground">
                    {derived.primarySharedVar.functions
                      .map((fn) => `${fn.name}() (${fn.file})`)
                      .join(" ↔ ")}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No shared variables detected.</p>
              )}

              <div>
                <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  All detected shared variables ({graph.shared_variables.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {graph.shared_variables.map((variable) => {
                    const isSelected = activeSelection?.id === `shared:${variable.name}`;
                    return (
                      <button
                        key={variable.name}
                        type="button"
                        className={`rounded-sm border px-2.5 py-1.5 font-mono text-[10px] transition-colors ${
                          isSelected
                            ? "border-warning bg-warning/15 text-foreground"
                            : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                        }`}
                        onClick={() => setSelectedId(`shared:${variable.name}`)}
                      >
                        {variable.name} ({variable.functions.length})
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Panel>

          {derived.asyncDispatchEdges.length > 0 ? (
            <Panel className="mt-4 border-chart-5/35 bg-chart-5/5 p-4 sm:p-5">
              <SectionHeading
                title="Asynchronous Celery Dispatches"
                detail={`${derived.asyncDispatchEdges.length} queued task dispatch edge(s) — execution order and cross-process timing are not guaranteed`}
              />
              <div className="flex flex-wrap gap-2">
                {derived.asyncDispatchEdges.map((edge) => {
                  const sourceLabel = derived.nodesById.get(edge.source)?.label ?? edge.source;
                  const targetLabel = derived.nodesById.get(edge.target)?.label ?? edge.target;
                  return (
                    <span
                      key={`${edge.source}:async:${edge.target}`}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-chart-5/40 bg-background px-2.5 py-1 font-mono text-[11px] text-foreground"
                    >
                      <span>{sourceLabel}()</span>
                      <span className="text-chart-5" aria-hidden="true">
                        ⇢
                      </span>
                      <span>{targetLabel}()</span>
                      <span className="text-[10px] text-chart-5">(async)</span>
                    </span>
                  );
                })}
              </div>
            </Panel>
          ) : null}

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Panel className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
                <SectionHeading
                  title="Graph nodes"
                  detail={`${filteredNodes.length} of ${graph.nodes.length} nodes`}
                />
                <div className="flex flex-wrap gap-1">
                  {(["all", "flag", "function", "file"] as const).map((kind) => (
                    <Button
                      key={kind}
                      type="button"
                      size="sm"
                      variant={nodeKindFilter === kind ? "secondary" : "ghost"}
                      className="h-7 px-2 text-[10px] capitalize"
                      onClick={() => setNodeKindFilter(kind)}
                    >
                      {kind}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="max-h-72 divide-y divide-border overflow-auto">
                {filteredNodes.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedId(node.id)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/50 sm:px-5 ${
                      activeSelection?.id === node.id ? "bg-primary/10" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs text-foreground">{node.label}</p>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        {node.file ? `${node.file} · ` : ""}
                        {node.id}
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0 font-mono text-[10px] uppercase">
                      {node.kind}
                    </Badge>
                  </button>
                ))}
              </div>
            </Panel>

            <Panel className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
                <SectionHeading
                  title="Graph relationships"
                  detail={`${filteredEdges.length} of ${graph.edges.length} edges`}
                />
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { value: "all", label: "all" },
                      { value: "checks", label: "checks" },
                      { value: "calls", label: "calls" },
                      { value: "dispatches_async", label: "Async Dispatch" },
                      { value: "defined_in", label: "defined_in" },
                    ] as const
                  ).map((relation) => (
                    <Button
                      key={relation.value}
                      type="button"
                      size="sm"
                      variant={edgeRelationFilter === relation.value ? "secondary" : "ghost"}
                      className="h-7 px-2 text-[10px]"
                      onClick={() => setEdgeRelationFilter(relation.value)}
                    >
                      {relation.label}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="max-h-72 divide-y divide-border overflow-auto">
                {filteredEdges.map((edge) => {
                  const sourceLabel = derived.nodesById.get(edge.source)?.label ?? edge.source;
                  const targetLabel = derived.nodesById.get(edge.target)?.label ?? edge.target;
                  const isAsync = edge.relation === "dispatches_async";
                  return (
                    <div
                      key={`${edge.source}:${edge.relation}:${edge.target}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-5"
                    >
                      <div className="min-w-0 truncate font-mono text-[11px] text-foreground">
                        {sourceLabel}{" "}
                        <span className={isAsync ? "text-chart-5" : "text-primary"}>
                          {isAsync ? "⇢" : "→"}
                        </span>{" "}
                        {targetLabel}
                      </div>
                      <Badge
                        variant="outline"
                        className={`shrink-0 font-mono text-[10px] ${
                          isAsync ? "border-dashed border-chart-5/60 text-chart-5" : ""
                        }`}
                      >
                        {isAsync ? "Async Dispatch (dispatches_async)" : edge.relation}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </Panel>
          </div>

          <div className="mt-4 flex justify-end border-t border-border pt-4">
            <Button asChild size="sm" variant="ghost" className="text-primary">
              <Link to="/risks">
                Continue to risk intelligence <ArrowRight />
              </Link>
            </Button>
          </div>
        </>
      )}
    </AppShell>
  );
}

function LiveGraphCanvas({
  derived,
  sharedVariables,
  selectedId,
  onSelect,
  zoom,
}: {
  derived: {
    flagEntryPairs: Array<{ flag: GraphNode; fn: GraphNode }>;
    primaryOrchestrator: GraphNode | undefined;
    callEdges: GraphEdge[];
    asyncDispatchEdges: GraphEdge[];
    sharedWithFlags: SharedVariable[];
    primarySharedVar: SharedVariable | undefined;
  };
  sharedVariables: SharedVariable[];
  selectedId: string;
  onSelect: (id: string) => void;
  zoom: number;
}) {
  const rowCount = Math.max(derived.flagEntryPairs.length, 1);
  const canvasHeight = Math.max(420, 100 + rowCount * 112);

  const orchestratorY = Math.round(canvasHeight / 2 - 24);
  const primaryShared = derived.primarySharedVar ?? sharedVariables[0];

  const sharedConnectedFnIndices = derived.flagEntryPairs
    .map((pair, idx) => {
      if (!primaryShared) return -1;
      const matches = primaryShared.functions.some(
        (fn) => fn.name === pair.fn.label && fn.file === pair.fn.file,
      );
      return matches ? idx : -1;
    })
    .filter((idx) => idx >= 0);

  const sharedY =
    sharedConnectedFnIndices.length > 0
      ? Math.round(
          sharedConnectedFnIndices.reduce((acc, idx) => acc + (70 + idx * 112), 0) /
            sharedConnectedFnIndices.length,
        )
      : 126;

  const orchestratorCallees = new Set(
    derived.callEdges
      .filter((edge) => edge.source === derived.primaryOrchestrator?.id)
      .map((edge) => edge.target),
  );
  const orchestratorAsyncTargets = new Set(
    derived.asyncDispatchEdges
      .filter((edge) => edge.source === derived.primaryOrchestrator?.id)
      .map((edge) => edge.target),
  );
  const fnRowIndex = new Map<string, number>();
  derived.flagEntryPairs.forEach((pair, idx) => {
    if (!fnRowIndex.has(pair.fn.id)) {
      fnRowIndex.set(pair.fn.id, idx);
    }
  });

  return (
    <div className="overflow-auto p-4 sm:p-5">
      <div
        className="relative mx-auto min-w-[980px] origin-top-left transition-transform duration-200"
        style={{
          height: canvasHeight,
          transform: `scale(${zoom})`,
          width: `${100 / zoom}%`,
        }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 980 ${canvasHeight}`}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="dependency-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path d="M0 0L7 3.5L0 7Z" className="graph-arrow" />
            </marker>
            <marker
              id="async-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path d="M0 0L7 3.5L0 7Z" className="graph-arrow-async" />
            </marker>
            <marker
              id="shared-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path d="M0 0L7 3.5L0 7Z" className="graph-arrow-shared" />
            </marker>
          </defs>

          {derived.flagEntryPairs.map((pair, index) => {
            const yMid = 94 + index * 112;
            const orchestratorMid = orchestratorY + 24;
            return (
              <g key={`${pair.flag.id}:${pair.fn.id}:${index}`}>
                <path
                  d={`M192 ${yMid} C275 ${yMid} 295 ${yMid} 375 ${yMid}`}
                  className="graph-edge"
                  markerEnd="url(#dependency-arrow)"
                />
                {derived.primaryOrchestrator && orchestratorCallees.has(pair.fn.id) ? (
                  <path
                    d={`M760 ${orchestratorMid} C665 ${orchestratorMid} 640 ${yMid} 555 ${yMid}`}
                    className="graph-edge graph-edge-call"
                    markerEnd="url(#dependency-arrow)"
                  />
                ) : null}
                {derived.primaryOrchestrator && orchestratorAsyncTargets.has(pair.fn.id) ? (
                  <path
                    d={`M760 ${orchestratorMid} C665 ${orchestratorMid} 640 ${yMid} 555 ${yMid}`}
                    className="graph-edge graph-edge-async"
                    markerEnd="url(#async-arrow)"
                    data-testid="async-dispatch-edge"
                  />
                ) : null}
              </g>
            );
          })}

          {derived.asyncDispatchEdges.map((edge, idx) => {
            if (edge.source === derived.primaryOrchestrator?.id) return null;
            const sIdx = fnRowIndex.get(edge.source);
            const tIdx = fnRowIndex.get(edge.target);
            if (sIdx === undefined || tIdx === undefined || sIdx === tIdx) return null;
            const yStart = 94 + sIdx * 112;
            const yEnd = 94 + tIdx * 112;
            return (
              <path
                key={`async-fn-${edge.source}-${edge.target}-${idx}`}
                d={`M555 ${yStart} C622 ${yStart} 622 ${yEnd} 555 ${yEnd}`}
                className="graph-edge graph-edge-async"
                markerEnd="url(#async-arrow)"
                data-testid="async-dispatch-edge"
              />
            );
          })}

          {primaryShared
            ? sharedConnectedFnIndices.map((idx) => {
                const fnMid = 94 + idx * 112;
                const sharedMid = sharedY + 24;
                return (
                  <path
                    key={`shared-link-${idx}`}
                    d={`M555 ${fnMid} C610 ${fnMid} 620 ${sharedMid} 668 ${sharedMid}`}
                    className="graph-edge graph-edge-shared"
                    markerEnd="url(#shared-arrow)"
                  />
                );
              })
            : null}
        </svg>

        <div className="absolute left-2 top-6 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Feature flags
        </div>
        <div className="absolute left-[38%] top-6 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Entry functions
        </div>
        <div className="absolute left-[68%] top-6 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Shared state
        </div>
        <div className="absolute left-[78%] top-6 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Orchestrator
        </div>

        {derived.flagEntryPairs.map((pair, index) => {
          const y = 70 + index * 112;
          return (
            <div key={`${pair.flag.id}:${pair.fn.id}:${index}`}>
              <GraphNodeButton
                id={pair.flag.id}
                label={pair.flag.label}
                kind="flag"
                selected={selectedId === pair.flag.id}
                onSelect={onSelect}
                className="left-2"
                style={{ top: y, width: 184 }}
              />
              <GraphNodeButton
                id={pair.fn.id}
                label={`${pair.fn.label}()`}
                kind="function"
                selected={selectedId === pair.fn.id}
                onSelect={onSelect}
                className="left-[38%]"
                style={{ top: y, width: 180 }}
              />
            </div>
          );
        })}

        {primaryShared ? (
          <GraphNodeButton
            id={`shared:${primaryShared.name}`}
            label={primaryShared.name}
            kind="shared"
            selected={selectedId === `shared:${primaryShared.name}`}
            onSelect={onSelect}
            className="left-[68%]"
            style={{ top: sharedY, width: 140 }}
          />
        ) : null}

        {derived.primaryOrchestrator ? (
          <GraphNodeButton
            id={derived.primaryOrchestrator.id}
            label={`${derived.primaryOrchestrator.label}()`}
            kind="call"
            selected={selectedId === derived.primaryOrchestrator.id}
            onSelect={onSelect}
            className="left-[78%]"
            style={{ top: orchestratorY, width: 180 }}
          />
        ) : null}
      </div>
    </div>
  );
}

function GraphNodeButton({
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
  const emphasis =
    kind === "shared"
      ? "border-warning/50 bg-warning/10 text-foreground"
      : kind === "flag"
        ? "border-primary/35 text-foreground"
        : "border-border text-muted-foreground";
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
      {kind === "shared" ? (
        <span className="mr-1.5 size-1.5 shrink-0 rounded-full bg-warning" />
      ) : kind === "flag" ? (
        <span className="mr-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
      ) : null}
      {label}
    </Button>
  );
}
