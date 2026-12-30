import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, ArrowRight, Minus, Plus, RotateCcw } from "lucide-react";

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
import type { GraphEdge, SharedVariable } from "@/lib/flaglens-types";
import {
  COLUMN_GEOMETRY,
  computeGraphCanvasLayout,
  deriveGraphTopology,
  type GraphCanvasLayout,
  type PositionedGraphNode,
} from "@/lib/graph-layout";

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
  const [canvasPage, setCanvasPage] = useState(1);
  const [nodeKindFilter, setNodeKindFilter] = useState<"all" | "flag" | "function" | "file">("all");
  const [edgeRelationFilter, setEdgeRelationFilter] = useState<
    "all" | "checks" | "calls" | "dispatches_async" | "defined_in"
  >("all");

  useEffect(() => {
    setSelectedId(null);
    setZoom(1);
    setCanvasPage(1);
    setNodeKindFilter("all");
    setEdgeRelationFilter("all");
  }, [selectedProjectId]);

  const graph = hasSelectedProject ? graphQuery.data : null;

  const derived = useMemo(() => (graph ? deriveGraphTopology(graph) : null), [graph]);

  const canvasLayout = useMemo(
    () => (derived ? computeGraphCanvasLayout(derived, { page: canvasPage }) : null),
    [derived, canvasPage],
  );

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
                detail={`${graph.nodes.length} nodes · ${graph.edges.length} relationships · ${graph.shared_variables.length} shared variables · ${derived.orchestratorNodes.length} orchestrator(s)`}
              />
              <div className="flex flex-wrap items-center gap-2">
                {canvasLayout && canvasLayout.totalPages > 1 ? (
                  <div className="flex items-center gap-1 border-r border-border pr-2">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Previous topology page"
                      title="Previous topology page"
                      disabled={canvasLayout.page <= 1}
                      onClick={() => setCanvasPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft />
                    </Button>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      Page {canvasLayout.page} of {canvasLayout.totalPages}
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Next topology page"
                      title="Next topology page"
                      disabled={canvasLayout.page >= canvasLayout.totalPages}
                      onClick={() => setCanvasPage((p) => Math.min(canvasLayout.totalPages, p + 1))}
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                ) : null}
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
            </div>

            {canvasLayout && canvasLayout.nodes.length > 0 ? (
              <LiveGraphCanvas
                layout={canvasLayout}
                selectedId={activeSelection?.id ?? ""}
                onSelect={setSelectedId}
                zoom={zoom}
              />
            ) : (
              <div className="px-5 py-10 text-center text-xs text-muted-foreground">
                No flag-to-function (`checks`), shared-variable, or orchestrator pathways were found
                in the canvas view. Inspect all {graph.nodes.length} nodes and {graph.edges.length}{" "}
                relationships below.
              </div>
            )}

            <div className="grid border-t border-border lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[10px] text-muted-foreground sm:px-5">
                <span className="flex items-center gap-2">
                  <i className="size-2 rounded-full bg-primary" />
                  Direct: Flag → function (`checks`)
                </span>
                <span className="flex items-center gap-2">
                  <i className="size-2 rounded-full bg-muted-foreground" />
                  Direct: Call (`calls`)
                </span>
                <span className="flex items-center gap-2">
                  <i className="h-0.5 w-3.5 border-t-2 border-dashed border-chart-5" />
                  Uncertain: Async dispatch (`dispatches_async`, order not guaranteed)
                </span>
                <span className="flex items-center gap-2">
                  <i className="size-2 rounded-full bg-warning" />
                  Static/uncertain: Shared resource path
                </span>
                <span className="text-muted-foreground">
                  {canvasLayout
                    ? `Showing ${canvasLayout.nodes.length} bounded node(s) across ${canvasLayout.edges.length} direct/static link(s) (of ${graph.edges.length} total)`
                    : `Showing ${graph.edges.length} analyzed relationships`}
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
                          {activeSelection.variable.functions.map((fn) => {
                            const targetNodeId = `function:${fn.file}:${fn.name}`;
                            const exists = derived.nodesById.has(targetNodeId);
                            return (
                              <li key={`${fn.file}:${fn.name}`}>
                                {exists ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedId(targetNodeId)}
                                    className="text-left underline-offset-2 hover:text-primary hover:underline"
                                  >
                                    {fn.name}() · {fn.file}
                                  </button>
                                ) : (
                                  <span>
                                    {fn.name}() · {fn.file}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                        <p className="text-[10px] text-warning">
                          Uncertain/static relationship: same symbol/model identifier detected; row
                          overlap and runtime execution order are not statically guaranteed.
                        </p>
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
                        {selectedIncoming.length > 0 ? (
                          <div className="space-y-1 pt-1">
                            <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                              Direct Incoming
                            </p>
                            {selectedIncoming.slice(0, 6).map((edge) => {
                              const label =
                                derived.nodesById.get(edge.source)?.label ?? edge.source;
                              const isAsync = edge.relation === "dispatches_async";
                              return (
                                <button
                                  key={`in:${edge.source}:${edge.relation}:${edge.target}`}
                                  type="button"
                                  onClick={() => setSelectedId(edge.source)}
                                  className="block w-full truncate text-left font-mono text-[10px] text-foreground hover:text-primary"
                                >
                                  {label} (
                                  {isAsync ? "async / uncertain" : `direct · ${edge.relation}`}) →
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                        {selectedOutgoing.length > 0 ? (
                          <div className="space-y-1 pt-1">
                            <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                              Direct Outgoing
                            </p>
                            {selectedOutgoing.slice(0, 6).map((edge) => {
                              const label =
                                derived.nodesById.get(edge.target)?.label ?? edge.target;
                              const isAsync = edge.relation === "dispatches_async";
                              return (
                                <button
                                  key={`out:${edge.source}:${edge.relation}:${edge.target}`}
                                  type="button"
                                  onClick={() => setSelectedId(edge.target)}
                                  className="block w-full truncate text-left font-mono text-[10px] text-foreground hover:text-primary"
                                >
                                  {isAsync ? "async / uncertain" : `direct · ${edge.relation}`} →{" "}
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                        {(derived.transitiveBySourceId.get(activeSelection.id) ?? []).length > 0 ? (
                          <div className="space-y-1 border-t border-border pt-2">
                            <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                              Transitive paths (2 hops)
                            </p>
                            {(derived.transitiveBySourceId.get(activeSelection.id) ?? [])
                              .slice(0, 4)
                              .map((rel) => (
                                <p
                                  key={`trans:${rel.viaNodeId}:${rel.targetNodeId}`}
                                  className="break-words font-mono text-[10px] text-foreground"
                                >
                                  {rel.pathLabels.join(" → ")}
                                  {rel.uncertain ? " (uncertain async hop)" : " (transitive)"}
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
  layout,
  selectedId,
  onSelect,
  zoom,
}: {
  layout: GraphCanvasLayout;
  selectedId: string;
  onSelect: (id: string) => void;
  zoom: number;
}) {
  return (
    <div className="w-full max-w-full overflow-x-auto p-4 sm:p-5">
      <div
        className="relative origin-top-left transition-transform duration-200"
        style={{
          width: layout.width,
          height: layout.height,
          transform: `scale(${zoom})`,
        }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${layout.width} ${layout.height}`}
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

          {layout.edges.map((edge) => {
            const isAsync = edge.relation === "dispatches_async";
            const isShared = edge.relation === "shared";
            const isCall = edge.relation === "calls";
            const edgeClass = isAsync
              ? "graph-edge graph-edge-async"
              : isShared
                ? "graph-edge graph-edge-shared"
                : isCall
                  ? "graph-edge graph-edge-call"
                  : "graph-edge";
            const markerEnd = isAsync
              ? "url(#async-arrow)"
              : isShared
                ? "url(#shared-arrow)"
                : "url(#dependency-arrow)";

            return (
              <path
                key={edge.key}
                d={edge.pathD}
                className={edgeClass}
                markerEnd={markerEnd}
                data-relationship={edge.relation}
                data-certainty={edge.relationshipClass}
                {...(isAsync ? { "data-testid": "async-dispatch-edge" } : {})}
              />
            );
          })}
        </svg>

        <div
          className="absolute top-5 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
          style={{ left: COLUMN_GEOMETRY.flag.x }}
        >
          Feature flags ({layout.totals.flags})
        </div>
        <div
          className="absolute top-5 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
          style={{ left: COLUMN_GEOMETRY.function.x }}
        >
          Entry functions ({layout.totals.functions})
        </div>
        <div
          className="absolute top-5 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
          style={{ left: COLUMN_GEOMETRY.shared.x }}
        >
          Shared state ({layout.totals.shared})
        </div>
        <div
          className="absolute top-5 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
          style={{ left: COLUMN_GEOMETRY.orchestrator.x }}
        >
          Orchestrators ({layout.totals.orchestrators})
        </div>

        {layout.nodes.map((node) => (
          <GraphNodeButton
            key={node.id}
            node={node}
            selected={selectedId === node.id}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}

function GraphNodeButton({
  node,
  selected,
  onSelect,
}: {
  node: PositionedGraphNode;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const emphasis =
    node.kind === "shared"
      ? "border-warning/50 bg-warning/10 text-foreground"
      : node.kind === "flag"
        ? "border-primary/35 text-foreground"
        : "border-border text-muted-foreground";
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => onSelect(node.id)}
      className={`absolute z-10 justify-start overflow-hidden border bg-card px-2.5 text-left font-mono text-[10px] ${emphasis} ${selected ? "ring-1 ring-primary/60" : ""}`}
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
      }}
      data-graph-node={node.id}
      data-graph-column={node.column}
      data-node-box={`${node.x},${node.y},${node.width},${node.height}`}
      aria-pressed={selected}
      title={node.file ? `${node.label} (${node.file})` : node.label}
    >
      {node.kind === "shared" ? (
        <span className="mr-1.5 size-1.5 shrink-0 rounded-full bg-warning" />
      ) : node.kind === "flag" ? (
        <span className="mr-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
      ) : null}
      <span className="min-w-0 truncate">{node.label}</span>
    </Button>
  );
}
