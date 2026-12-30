import type { GraphEdge, GraphNode, GraphResponse, SharedVariable } from "@/lib/flaglens-types";

export const CANVAS_WIDTH = 988;
export const CANVAS_TOP_PADDING = 56;
export const CANVAS_BOTTOM_PADDING = 28;
export const CANVAS_MIN_HEIGHT = 340;
export const CANVAS_NODE_HEIGHT = 48;
export const CANVAS_ROW_PITCH = 76;
export const DEFAULT_CANVAS_PAGE_SIZE = 8;

export type GraphCanvasColumn = "flag" | "function" | "shared" | "orchestrator";

export const COLUMN_GEOMETRY: Record<GraphCanvasColumn, { x: number; width: number }> = {
  flag: { x: 16, width: 188 },
  function: { x: 264, width: 196 },
  shared: { x: 520, width: 196 },
  orchestrator: { x: 776, width: 196 },
};

export interface PositionedGraphNode {
  id: string;
  label: string;
  kind: "flag" | "function" | "shared" | "call";
  column: GraphCanvasColumn;
  x: number;
  y: number;
  width: number;
  height: number;
  file?: string;
}

export interface CanvasEdgeRender {
  key: string;
  sourceId: string;
  targetId: string;
  relation: "checks" | "calls" | "dispatches_async" | "shared";
  relationshipClass: "direct" | "uncertain";
  pathD: string;
}

export interface TransitiveRelation {
  viaNodeId: string;
  viaLabel: string;
  targetNodeId: string;
  targetLabel: string;
  pathLabels: string[];
  uncertain: boolean;
}

export interface DerivedGraphTopology {
  nodesById: Map<string, GraphNode>;
  flagNodes: GraphNode[];
  functionNodes: GraphNode[];
  fileNodes: GraphNode[];
  checkEdges: GraphEdge[];
  callEdges: GraphEdge[];
  asyncDispatchEdges: GraphEdge[];
  flagEntryPairs: Array<{ flag: GraphNode; fn: GraphNode }>;
  orchestratorNodes: GraphNode[];
  primaryOrchestrator: GraphNode | undefined;
  entryAndTargetFunctions: GraphNode[];
  sharedWithFlags: SharedVariable[];
  allSharedVariables: SharedVariable[];
  primarySharedVar: SharedVariable | undefined;
  transitiveBySourceId: Map<string, TransitiveRelation[]>;
}

export interface GraphCanvasLayout {
  width: number;
  height: number;
  page: number;
  totalPages: number;
  pageSize: number;
  nodes: PositionedGraphNode[];
  edges: CanvasEdgeRender[];
  totals: {
    flags: number;
    functions: number;
    shared: number;
    orchestrators: number;
  };
}

export function deriveGraphTopology(graph: GraphResponse): DerivedGraphTopology {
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

  const flaggedFnIds = new Set(flagEntryPairs.map((pair) => pair.fn.id));
  const asyncTargetIds = new Set(asyncDispatchEdges.map((edge) => edge.target));
  const relevantFnIds = new Set<string>([...flaggedFnIds, ...asyncTargetIds]);

  const entryAndTargetFunctions: GraphNode[] = [];
  const seenFnIds = new Set<string>();
  for (const pair of flagEntryPairs) {
    if (!seenFnIds.has(pair.fn.id)) {
      seenFnIds.add(pair.fn.id);
      entryAndTargetFunctions.push(pair.fn);
    }
  }
  for (const edge of asyncDispatchEdges) {
    const fn = nodesById.get(edge.target);
    if (fn && fn.kind === "function" && !seenFnIds.has(fn.id)) {
      seenFnIds.add(fn.id);
      entryAndTargetFunctions.push(fn);
    }
  }

  // Identify all orchestrator functions (callers or async dispatchers into relevant functions,
  // excluding functions that are purely downstream leaf checks when possible; fall back cleanly).
  const orchestratorCounts = new Map<string, number>();
  for (const edge of [...callEdges, ...asyncDispatchEdges]) {
    if (
      relevantFnIds.has(edge.target) &&
      edge.source !== edge.target &&
      !flaggedFnIds.has(edge.source)
    ) {
      orchestratorCounts.set(edge.source, (orchestratorCounts.get(edge.source) ?? 0) + 1);
    }
  }
  // Also include multi-target callers even if flagged themselves, when not already in entry functions
  for (const edge of [...callEdges, ...asyncDispatchEdges]) {
    if (relevantFnIds.has(edge.target) && !seenFnIds.has(edge.source)) {
      orchestratorCounts.set(edge.source, (orchestratorCounts.get(edge.source) ?? 0) + 1);
    }
  }

  const orchestratorNodes = Array.from(orchestratorCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => nodesById.get(id))
    .filter((node): node is GraphNode => Boolean(node));

  const primaryOrchestrator = orchestratorNodes[0];

  const flaggedFnKeys = new Set(
    flagEntryPairs.map((pair) => `${pair.fn.file ?? ""}:${pair.fn.label}`),
  );
  const sharedWithFlags = graph.shared_variables.filter((variable) =>
    variable.functions.some((fn) => flaggedFnKeys.has(`${fn.file}:${fn.name}`)),
  );

  const primarySharedVar = sharedWithFlags[0] ?? graph.shared_variables[0];

  // Compute exact 2-hop transitive function/flag call paths (strictly backed by actual edges).
  const outgoingAdj = new Map<string, GraphEdge[]>();
  for (const edge of [...checkEdges, ...callEdges, ...asyncDispatchEdges]) {
    const list = outgoingAdj.get(edge.source) ?? [];
    list.push(edge);
    outgoingAdj.set(edge.source, list);
  }

  const transitiveBySourceId = new Map<string, TransitiveRelation[]>();
  for (const node of graph.nodes) {
    if (node.kind !== "flag" && node.kind !== "function") continue;
    const directEdges = outgoingAdj.get(node.id) ?? [];
    const directTargets = new Set(directEdges.map((e) => e.target));
    const transitive: TransitiveRelation[] = [];
    const seenTargets = new Set<string>();

    for (const firstEdge of directEdges) {
      const midNode = nodesById.get(firstEdge.target);
      if (!midNode) continue;
      for (const secondEdge of outgoingAdj.get(midNode.id) ?? []) {
        if (
          secondEdge.target === node.id ||
          directTargets.has(secondEdge.target) ||
          seenTargets.has(secondEdge.target)
        ) {
          continue;
        }
        const endNode = nodesById.get(secondEdge.target);
        if (!endNode) continue;
        seenTargets.add(endNode.id);
        transitive.push({
          viaNodeId: midNode.id,
          viaLabel: midNode.kind === "function" ? `${midNode.label}()` : midNode.label,
          targetNodeId: endNode.id,
          targetLabel: endNode.kind === "function" ? `${endNode.label}()` : endNode.label,
          pathLabels: [
            node.kind === "function" ? `${node.label}()` : node.label,
            midNode.kind === "function" ? `${midNode.label}()` : midNode.label,
            endNode.kind === "function" ? `${endNode.label}()` : endNode.label,
          ],
          uncertain:
            firstEdge.relation === "dispatches_async" || secondEdge.relation === "dispatches_async",
        });
      }
    }
    if (transitive.length > 0) {
      transitiveBySourceId.set(node.id, transitive);
    }
  }

  return {
    nodesById,
    flagNodes,
    functionNodes,
    fileNodes,
    checkEdges,
    callEdges,
    asyncDispatchEdges,
    flagEntryPairs,
    orchestratorNodes,
    primaryOrchestrator,
    entryAndTargetFunctions,
    sharedWithFlags,
    allSharedVariables: graph.shared_variables,
    primarySharedVar,
    transitiveBySourceId,
  };
}

export function computeGraphCanvasLayout(
  derived: DerivedGraphTopology,
  options?: { page?: number; pageSize?: number },
): GraphCanvasLayout {
  const pageSize = Math.max(1, options?.pageSize ?? DEFAULT_CANVAS_PAGE_SIZE);

  // Deduplicate flag nodes anchored cleanly to check edges first, then any remaining flag nodes.
  const orderedFlags: GraphNode[] = [];
  const seenFlagIds = new Set<string>();
  for (const pair of derived.flagEntryPairs) {
    if (!seenFlagIds.has(pair.flag.id)) {
      seenFlagIds.add(pair.flag.id);
      orderedFlags.push(pair.flag);
    }
  }
  for (const flag of derived.flagNodes) {
    if (!seenFlagIds.has(flag.id)) {
      seenFlagIds.add(flag.id);
      orderedFlags.push(flag);
    }
  }

  const orderedFunctions = derived.entryAndTargetFunctions;
  const orderedShared =
    derived.sharedWithFlags.length > 0 ? derived.sharedWithFlags : derived.allSharedVariables;
  const orderedOrchestrators = derived.orchestratorNodes;

  const maxColLength = Math.max(
    orderedFlags.length,
    orderedFunctions.length,
    orderedShared.length,
    orderedOrchestrators.length,
    1,
  );
  const totalPages = Math.max(1, Math.ceil(maxColLength / pageSize));
  const safePage = Math.min(Math.max(1, options?.page ?? 1), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = startIdx + pageSize;

  const pageFlags = orderedFlags.slice(startIdx, endIdx);
  const pageFunctions = orderedFunctions.slice(startIdx, endIdx);
  const pageShared = orderedShared.slice(startIdx, endIdx);
  const pageOrchestrators = orderedOrchestrators.slice(startIdx, endIdx);

  const nodes: PositionedGraphNode[] = [];
  const nodeBoxById = new Map<string, PositionedGraphNode>();

  const placeColumn = <T>(
    items: T[],
    column: GraphCanvasColumn,
    mapper: (item: T) => {
      id: string;
      label: string;
      kind: PositionedGraphNode["kind"];
      file?: string;
    },
  ) => {
    const geom = COLUMN_GEOMETRY[column];
    items.forEach((item, index) => {
      const info = mapper(item);
      const box: PositionedGraphNode = {
        id: info.id,
        label: info.label,
        kind: info.kind,
        column,
        x: geom.x,
        y: CANVAS_TOP_PADDING + index * CANVAS_ROW_PITCH,
        width: geom.width,
        height: CANVAS_NODE_HEIGHT,
        ...(info.file ? { file: info.file } : {}),
      };
      nodes.push(box);
      nodeBoxById.set(box.id, box);
    });
  };

  placeColumn(pageFlags, "flag", (flag) => ({
    id: flag.id,
    label: flag.label,
    kind: "flag",
    ...(flag.file ? { file: flag.file } : {}),
  }));

  placeColumn(pageFunctions, "function", (fn) => ({
    id: fn.id,
    label: `${fn.label}()`,
    kind: "function",
    ...(fn.file ? { file: fn.file } : {}),
  }));

  placeColumn(pageShared, "shared", (variable) => ({
    id: `shared:${variable.name}`,
    label: variable.name,
    kind: "shared",
  }));

  placeColumn(pageOrchestrators, "orchestrator", (orch) => ({
    id: orch.id,
    label: `${orch.label}()`,
    kind: "call",
    ...(orch.file ? { file: orch.file } : {}),
  }));

  const maxVisibleRows = Math.max(
    pageFlags.length,
    pageFunctions.length,
    pageShared.length,
    pageOrchestrators.length,
    1,
  );
  const height = Math.max(
    CANVAS_MIN_HEIGHT,
    CANVAS_TOP_PADDING + maxVisibleRows * CANVAS_ROW_PITCH + CANVAS_BOTTOM_PADDING,
  );

  // Build strict backend-derived SVG edges strictly connecting visible positioned boxes.
  const edges: CanvasEdgeRender[] = [];
  const seenEdgeKeys = new Set<string>();

  const pushEdge = (edge: CanvasEdgeRender) => {
    if (seenEdgeKeys.has(edge.key)) return;
    seenEdgeKeys.add(edge.key);
    edges.push(edge);
  };

  const connectLeftToRight = (src: PositionedGraphNode, dst: PositionedGraphNode): string => {
    const x1 = src.x + src.width;
    const y1 = src.y + src.height / 2;
    const x2 = dst.x;
    const y2 = dst.y + dst.height / 2;
    const dx = Math.max(24, (x2 - x1) * 0.45);
    return `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
  };

  const connectRightToLeft = (src: PositionedGraphNode, dst: PositionedGraphNode): string => {
    const x1 = src.x;
    const y1 = src.y + src.height / 2;
    const x2 = dst.x + dst.width;
    const y2 = dst.y + dst.height / 2;
    const dx = Math.max(36, (x1 - x2) * 0.38);
    // Curve gently above or below intermediate shared column midpoints so arrows stay legible.
    const detourY = (y1 + y2) / 2 - 26;
    return `M${x1} ${y1} C${x1 - dx} ${detourY} ${x2 + dx} ${detourY} ${x2} ${y2}`;
  };

  const connectSameColumnArc = (src: PositionedGraphNode, dst: PositionedGraphNode): string => {
    const x = src.x + src.width;
    const y1 = src.y + src.height / 2;
    const y2 = dst.y + dst.height / 2;
    return `M${x} ${y1} C${x + 42} ${y1} ${x + 42} ${y2} ${x} ${y2}`;
  };

  for (const edge of derived.checkEdges) {
    const src = nodeBoxById.get(edge.source);
    const dst = nodeBoxById.get(edge.target);
    if (!src || !dst) continue;
    pushEdge({
      key: `checks:${src.id}->${dst.id}`,
      sourceId: src.id,
      targetId: dst.id,
      relation: "checks",
      relationshipClass: "direct",
      pathD: connectLeftToRight(src, dst),
    });
  }

  for (const edge of derived.callEdges) {
    const src = nodeBoxById.get(edge.source);
    const dst = nodeBoxById.get(edge.target);
    if (!src || !dst || src.id === dst.id) continue;
    const pathD =
      src.column === dst.column
        ? connectSameColumnArc(src, dst)
        : src.x > dst.x
          ? connectRightToLeft(src, dst)
          : connectLeftToRight(src, dst);
    pushEdge({
      key: `calls:${src.id}->${dst.id}`,
      sourceId: src.id,
      targetId: dst.id,
      relation: "calls",
      relationshipClass: "direct",
      pathD,
    });
  }

  for (const edge of derived.asyncDispatchEdges) {
    const src = nodeBoxById.get(edge.source);
    const dst = nodeBoxById.get(edge.target);
    if (!src || !dst || src.id === dst.id) continue;
    const pathD =
      src.column === dst.column
        ? connectSameColumnArc(src, dst)
        : src.x > dst.x
          ? connectRightToLeft(src, dst)
          : connectLeftToRight(src, dst);
    pushEdge({
      key: `dispatches_async:${src.id}->${dst.id}`,
      sourceId: src.id,
      targetId: dst.id,
      relation: "dispatches_async",
      relationshipClass: "uncertain",
      pathD,
    });
  }

  for (const variable of pageShared) {
    const sharedBox = nodeBoxById.get(`shared:${variable.name}`);
    if (!sharedBox) continue;
    for (const fn of variable.functions) {
      const fnBox =
        nodeBoxById.get(`function:${fn.file}:${fn.name}`) ??
        nodes.find(
          (n) =>
            n.column === "function" &&
            n.label === `${fn.name}()` &&
            (!n.file || n.file === fn.file),
        );
      if (!fnBox) continue;
      pushEdge({
        key: `shared:${fnBox.id}->${sharedBox.id}`,
        sourceId: fnBox.id,
        targetId: sharedBox.id,
        relation: "shared",
        relationshipClass: "uncertain",
        pathD: connectLeftToRight(fnBox, sharedBox),
      });
    }
  }

  return {
    width: CANVAS_WIDTH,
    height,
    page: safePage,
    totalPages,
    pageSize,
    nodes,
    edges,
    totals: {
      flags: orderedFlags.length,
      functions: orderedFunctions.length,
      shared: orderedShared.length,
      orchestrators: orderedOrchestrators.length,
    },
  };
}
