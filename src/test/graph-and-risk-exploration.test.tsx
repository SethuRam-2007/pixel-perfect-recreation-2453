import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setAuthToken } from "@/lib/flaglens-api";
import type {
  FlagsResponse,
  GraphResponse,
  ProjectSummary,
  RiskInteraction,
  RisksResponse,
} from "@/lib/flaglens-types";
import { routeTree } from "@/routeTree.gen";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeProject(projectId: string, name: string): ProjectSummary {
  return {
    project_id: projectId,
    project_name: name,
    owner_id: "usr_alice",
    archive_filename: `${projectId}.zip`,
    source_type: "uploaded",
    execution_allowed: false,
    upload_status: "accepted",
    uploaded_at: "2026-12-30T10:00:00Z",
    accepted_python_files: 6,
    accepted_files: ["views.py", "billing.py", "orders.py"],
    skipped_files: [],
    warnings: [],
    validation_errors: [],
    total_bytes: 2048,
    total_lines: 180,
    analysis_status: "completed",
    static_analysis_status: "Completed",
    runtime_verification_status: "Not Executed",
    analyzed_at: "2026-12-30T10:01:00Z",
    analysis_error: null,
    evaluation: null,
  };
}

interface ParsedBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function boxesOverlap(a: ParsedBox, b: ParsedBox): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function renderRoutedApp(initialPath: "/graph" | "/risks") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const history = createMemoryHistory({ initialEntries: [initialPath] });
  const router = createRouter({ routeTree, history, context: { queryClient } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(router.state.status).toBe("idle");
  });
  return { ...view, queryClient, router };
}

function makeRiskItem(
  overrides: Partial<RiskInteraction> & { pair_id: string; flags: [string, string] },
): RiskInteraction {
  return {
    risk_score: 50,
    risk_level: "MEDIUM",
    should_generate_tests: false,
    priority: 1,
    score_breakdown: {
      shared_function: 20,
      shared_state: 0,
      conditional_path: 15,
      exception_path: 15,
    },
    affected_modules: ["orders.py"],
    affected_functions: ["process_order"],
    shared_symbols: [],
    reachable_exceptions: [],
    evidence: [],
    recommended_test_focus: null,
    multi_flag_context: null,
    ...overrides,
  };
}

describe("Graph and risk exploration improvements", () => {
  afterEach(() => {
    setAuthToken(null);
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders non-overlapping nodes across multiple shared resources, multiple orchestrators, and accurate direct/transitive/uncertain relations", async () => {
    const project = makeProject("proj_graph_rich", "Rich Topology App");
    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

    const graphPayload: GraphResponse = {
      nodes: [
        { id: "flag:FAST_CHECKOUT", kind: "flag", label: "FAST_CHECKOUT" },
        { id: "flag:PROMO_PRICING", kind: "flag", label: "PROMO_PRICING" },
        { id: "flag:ASYNC_NOTIFY", kind: "flag", label: "ASYNC_NOTIFY" },
        {
          id: "function:checkout.py:apply_discount",
          kind: "function",
          label: "apply_discount",
          file: "checkout.py",
        },
        {
          id: "function:checkout.py:submit_order",
          kind: "function",
          label: "submit_order",
          file: "checkout.py",
        },
        {
          id: "function:notify.py:send_receipt",
          kind: "function",
          label: "send_receipt",
          file: "notify.py",
        },
        {
          id: "function:views.py:checkout_handler",
          kind: "function",
          label: "checkout_handler",
          file: "views.py",
        },
        {
          id: "function:cron.py:reconcile_orders",
          kind: "function",
          label: "reconcile_orders",
          file: "cron.py",
        },
      ],
      edges: [
        {
          source: "flag:FAST_CHECKOUT",
          target: "function:checkout.py:submit_order",
          relation: "checks",
        },
        {
          source: "flag:PROMO_PRICING",
          target: "function:checkout.py:apply_discount",
          relation: "checks",
        },
        {
          source: "flag:ASYNC_NOTIFY",
          target: "function:notify.py:send_receipt",
          relation: "checks",
        },
        {
          source: "function:views.py:checkout_handler",
          target: "function:checkout.py:submit_order",
          relation: "calls",
        },
        {
          source: "function:views.py:checkout_handler",
          target: "function:checkout.py:apply_discount",
          relation: "calls",
        },
        {
          source: "function:cron.py:reconcile_orders",
          target: "function:checkout.py:submit_order",
          relation: "calls",
        },
        {
          source: "function:checkout.py:submit_order",
          target: "function:notify.py:send_receipt",
          relation: "dispatches_async",
        },
      ],
      shared_variables: [
        {
          name: "orm:Order",
          functions: [
            { name: "submit_order", file: "checkout.py" },
            { name: "apply_discount", file: "checkout.py" },
          ],
        },
        {
          name: "pricing_cache",
          functions: [
            { name: "apply_discount", file: "checkout.py" },
            { name: "send_receipt", file: "notify.py" },
          ],
        },
      ],
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname;
      if (path === "/health") return jsonResponse({ status: "ok" });
      if (path === "/auth/config") {
        return jsonResponse({
          auth_required: true,
          auth_ready: true,
          registration_enabled: true,
          session_ttl_seconds: 3600,
        });
      }
      if (path === "/auth/me") {
        return jsonResponse({
          user: { user_id: "usr_alice", username: "alice" },
          session: { sid: "sid_1", expires_at: "2099-01-01T00:00:00+00:00" },
        });
      }
      if (path === "/projects") return jsonResponse({ total: 1, projects: [project] });
      if (path === "/graph") return jsonResponse(graphPayload);
      return jsonResponse({ detail: "Not found" }, 404);
    });

    const { container } = await renderRoutedApp("/graph");

    await waitFor(() => {
      expect(screen.getByText("Feature flags (3)")).toBeInTheDocument();
    });

    // Verify multiple shared resources & multiple orchestrators are rendered simultaneously
    expect(container.querySelector('[data-graph-node="shared:orm:Order"]')).toBeInTheDocument();
    expect(container.querySelector('[data-graph-node="shared:pricing_cache"]')).toBeInTheDocument();
    expect(
      container.querySelector('[data-graph-node="function:views.py:checkout_handler"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-graph-node="function:cron.py:reconcile_orders"]'),
    ).toBeInTheDocument();

    // Verify responsive horizontal scroll wrapper prevents mobile page overflow
    const scrollWrapper = container.querySelector("[data-graph-node]")?.closest(".overflow-x-auto");
    expect(scrollWrapper).toHaveClass("max-w-full");

    // Verify zero overlap across EVERY pair of positioned nodes
    const nodeElements = Array.from(container.querySelectorAll<HTMLElement>("[data-node-box]"));
    expect(nodeElements.length).toBe(10);
    const parsedBoxes: ParsedBox[] = nodeElements.map((el) => {
      const [x, y, width, height] = (el.getAttribute("data-node-box") ?? "0,0,0,0")
        .split(",")
        .map(Number);
      return {
        id: el.getAttribute("data-graph-node") ?? "",
        x: x ?? 0,
        y: y ?? 0,
        width: width ?? 0,
        height: height ?? 0,
      };
    });
    for (let i = 0; i < parsedBoxes.length; i += 1) {
      for (let j = i + 1; j < parsedBoxes.length; j += 1) {
        const a = parsedBoxes[i]!;
        const b = parsedBoxes[j]!;
        expect(boxesOverlap(a, b)).toBe(false);
      }
    }

    // Verify exact backend edges (7 backend edges + 4 shared-variable links = 11 SVG paths, no invented links)
    const renderedEdges = Array.from(container.querySelectorAll("[data-relationship]"));
    expect(renderedEdges).toHaveLength(11);
    expect(container.querySelectorAll('[data-relationship="dispatches_async"]')).toHaveLength(1);

    // Click orchestrator checkout_handler -> shows source file, direct outgoing & 2-hop transitive async path
    const handlerBtn = container.querySelector<HTMLElement>(
      '[data-graph-node="function:views.py:checkout_handler"]',
    );
    expect(handlerBtn).toBeTruthy();
    fireEvent.click(handlerBtn!);

    expect(screen.getByText("Selected · Function")).toBeInTheDocument();
    expect(screen.getByText("views.py")).toBeInTheDocument();
    expect(screen.getByText("Direct Outgoing")).toBeInTheDocument();
    expect(screen.getByText("Transitive paths (2 hops)")).toBeInTheDocument();
    expect(
      screen.getByText(
        /checkout_handler\(\) → submit_order\(\) → send_receipt\(\) \(uncertain async hop\)/,
      ),
    ).toBeInTheDocument();

    // Shared variable selection displays uncertainty note cleanly
    const sharedBtn = container.querySelector<HTMLElement>(
      '[data-graph-node="shared:pricing_cache"]',
    );
    fireEvent.click(sharedBtn!);
    expect(screen.getByText("Selected · Shared variable")).toBeInTheDocument();
    expect(
      screen.getByText(/row overlap and runtime execution order are not statically guaranteed/i),
    ).toBeInTheDocument();
  });

  it("bounds large graphs with canvas pagination and renders empty graph state cleanly", async () => {
    const largeProject = makeProject("proj_large_graph", "Large Graph App");
    const emptyProject = makeProject("proj_empty_graph", "Empty Graph App");

    const largeNodes: GraphResponse["nodes"] = [];
    const largeEdges: GraphResponse["edges"] = [];
    for (let i = 1; i <= 12; i += 1) {
      const idx = String(i).padStart(2, "0");
      largeNodes.push({ id: `flag:FLAG_${idx}`, kind: "flag", label: `FLAG_${idx}` });
      largeNodes.push({
        id: `function:mod_${idx}.py:fn_${idx}`,
        kind: "function",
        label: `fn_${idx}`,
        file: `mod_${idx}.py`,
      });
      largeEdges.push({
        source: `flag:FLAG_${idx}`,
        target: `function:mod_${idx}.py:fn_${idx}`,
        relation: "checks",
      });
    }

    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", largeProject.project_id);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const parsed = new URL(String(input));
      const path = parsed.pathname;
      const pid = parsed.searchParams.get("project_id");

      if (path === "/health") return jsonResponse({ status: "ok" });
      if (path === "/auth/config") {
        return jsonResponse({
          auth_required: true,
          auth_ready: true,
          registration_enabled: true,
          session_ttl_seconds: 3600,
        });
      }
      if (path === "/auth/me") {
        return jsonResponse({
          user: { user_id: "usr_alice", username: "alice" },
          session: { sid: "sid_1", expires_at: "2099-01-01T00:00:00+00:00" },
        });
      }
      if (path === "/projects") {
        return jsonResponse({ total: 2, projects: [largeProject, emptyProject] });
      }
      if (path === "/graph") {
        if (pid === largeProject.project_id) {
          return jsonResponse({
            nodes: largeNodes,
            edges: largeEdges,
            shared_variables: [],
          });
        }
        return jsonResponse({ nodes: [], edges: [], shared_variables: [] });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    const { container } = await renderRoutedApp("/graph");

    await waitFor(() => {
      expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    });

    // Page 1 bounded to 8 flags + 8 functions = 16 canvas nodes
    expect(container.querySelectorAll("[data-node-box]")).toHaveLength(16);
    expect(container.querySelector('[data-graph-node="flag:FLAG_01"]')).toBeInTheDocument();
    expect(container.querySelector('[data-graph-node="flag:FLAG_09"]')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next topology page" }));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-node-box]")).toHaveLength(8);
    expect(container.querySelector('[data-graph-node="flag:FLAG_09"]')).toBeInTheDocument();

    // Switch to empty project -> renders clean empty graph state
    fireEvent.change(screen.getByLabelText("Active workspace"), {
      target: { value: emptyProject.project_id },
    });

    await waitFor(() => {
      expect(screen.getByText("Dependency graph is not built yet")).toBeInTheDocument();
    });
  });

  it("supports risk search, severity/candidate/shared-state filters, sorting, pagination, keyboard navigation, empty state, and project isolation", async () => {
    const projectA = makeProject("proj_risk_a", "Large Risks Alpha");
    const projectB = makeProject("proj_risk_b", "Risks Beta Isolated");

    const alphaRisks: RiskInteraction[] = Array.from({ length: 12 }, (_, idx) => {
      const n = idx + 1;
      const flagA = `ALPHA_FLAG_${String(n).padStart(2, "0")}`;
      const flagB = `ALPHA_TARGET_${String(n).padStart(2, "0")}`;
      if (n === 1) {
        return makeRiskItem({
          pair_id: `${flagA}+${flagB}`,
          flags: [flagA, flagB],
          risk_score: 90,
          risk_level: "HIGH",
          should_generate_tests: true,
          score_breakdown: {
            shared_function: 30,
            shared_state: 30,
            conditional_path: 15,
            exception_path: 15,
          },
          affected_modules: ["billing.py"],
          affected_functions: ["reconcile_ledger"],
          shared_symbols: ["orm:Invoice"],
        });
      }
      if (n === 2) {
        return makeRiskItem({
          pair_id: "ZEBRA_UI+ZEBRA_PAY",
          flags: ["ZEBRA_UI", "ZEBRA_PAY"],
          risk_score: 45,
          risk_level: "MEDIUM",
          should_generate_tests: true,
          score_breakdown: {
            shared_function: 25,
            shared_state: 0,
            conditional_path: 20,
            exception_path: 0,
          },
          affected_modules: ["checkout.py"],
          affected_functions: ["pay_now"],
          shared_symbols: [],
        });
      }
      if (n === 12) {
        return makeRiskItem({
          pair_id: "AAA_FIRST+AAA_SECOND",
          flags: ["AAA_FIRST", "AAA_SECOND"],
          risk_score: 10,
          risk_level: "LOW",
          should_generate_tests: false,
          score_breakdown: {
            shared_function: 10,
            shared_state: 0,
            conditional_path: 0,
            exception_path: 0,
          },
          affected_modules: ["helpers.py"],
          affected_functions: ["format_text"],
          shared_symbols: [],
        });
      }
      return makeRiskItem({
        pair_id: `${flagA}+${flagB}`,
        flags: [flagA, flagB],
        risk_score: 30 - idx,
        risk_level: "LOW",
        should_generate_tests: false,
        affected_modules: ["orders.py"],
        affected_functions: ["order_step"],
        shared_symbols: [],
      });
    });

    const betaRisks: RiskInteraction[] = [
      makeRiskItem({
        pair_id: "BETA_FLAG_1+BETA_FLAG_2",
        flags: ["BETA_FLAG_1", "BETA_FLAG_2"],
        risk_score: 72,
        risk_level: "HIGH",
        should_generate_tests: false,
        score_breakdown: {
          shared_function: 22,
          shared_state: 30,
          conditional_path: 10,
          exception_path: 10,
        },
        affected_modules: ["beta_worker.py"],
        affected_functions: ["sync_beta"],
        shared_symbols: ["orm:BetaModel"],
      }),
    ];

    const emptyFlags = (pid: string): FlagsResponse => ({
      project_id: pid,
      total: 0,
      flags: [],
      usages: [],
      unsupported_patterns: [],
    });

    const makeResponse = (list: RiskInteraction[]): RisksResponse => ({
      schema_version: "1.0",
      generated_at: "2026-12-30T10:01:00Z",
      source_graph: "graph.json",
      total_flags: list.length + 1,
      total_pairs_analyzed: list.length,
      summary: {
        high: list.filter((r) => r.risk_level === "HIGH").length,
        medium: list.filter((r) => r.risk_level === "MEDIUM").length,
        low: list.filter((r) => r.risk_level === "LOW").length,
        test_candidates: list.filter((r) => r.should_generate_tests).length,
      },
      risks: list,
      warnings: [],
      limitations: [],
    });

    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", projectA.project_id);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const parsed = new URL(String(input));
      const path = parsed.pathname;
      const pid = parsed.searchParams.get("project_id");

      if (path === "/health") return jsonResponse({ status: "ok" });
      if (path === "/auth/config") {
        return jsonResponse({
          auth_required: true,
          auth_ready: true,
          registration_enabled: true,
          session_ttl_seconds: 3600,
        });
      }
      if (path === "/auth/me") {
        return jsonResponse({
          user: { user_id: "usr_alice", username: "alice" },
          session: { sid: "sid_1", expires_at: "2099-01-01T00:00:00+00:00" },
        });
      }
      if (path === "/projects") {
        return jsonResponse({ total: 2, projects: [projectA, projectB] });
      }
      if (path === "/flags") {
        return jsonResponse(emptyFlags(pid ?? projectA.project_id));
      }
      if (path === "/risks") {
        return jsonResponse(
          pid === projectB.project_id ? makeResponse(betaRisks) : makeResponse(alphaRisks),
        );
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    await renderRoutedApp("/risks");

    // Pagination: 12 items -> Page 1 of 2 (10 rows visible)
    await waitFor(() => {
      expect(screen.getByText("Showing 1–10 of 12 matching pair(s)")).toBeInTheDocument();
      expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    });
    expect(screen.queryByText("AAA_FIRST + AAA_SECOND")).not.toBeInTheDocument();

    // Next page -> shows items 11-12
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Showing 11–12 of 12 matching pair(s)")).toBeInTheDocument();
    expect(screen.getByText("AAA_FIRST + AAA_SECOND")).toBeInTheDocument();
    expect(screen.getByText(/Evidence breakdown ·/)).toBeInTheDocument();

    // Back to Page 1
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("Showing 1–10 of 12 matching pair(s)")).toBeInTheDocument();

    // Search by shared resource
    const searchInput = screen.getByLabelText("Search risk pairs");
    fireEvent.change(searchInput, { target: { value: "orm:Invoice" } });
    expect(screen.getByText("Showing 1–1 of 1 matching pair(s)")).toBeInTheDocument();
    expect(
      screen.getByText(/Evidence breakdown · ALPHA_FLAG_01 \+ ALPHA_TARGET_01/),
    ).toBeInTheDocument();

    // Search by source location (file/function)
    fireEvent.change(searchInput, { target: { value: "reconcile_ledger" } });
    expect(screen.getByText("ALPHA_FLAG_01 + ALPHA_TARGET_01")).toBeInTheDocument();

    // Search by flag/pair name
    fireEvent.change(searchInput, { target: { value: "ZEBRA_UI" } });
    expect(screen.getByText("ZEBRA_UI + ZEBRA_PAY")).toBeInTheDocument();
    expect(screen.getByText(/Evidence breakdown · ZEBRA_UI \+ ZEBRA_PAY/)).toBeInTheDocument();

    // Empty result state + Reset filters inside empty panel
    fireEvent.change(searchInput, { target: { value: "NON_EXISTENT_PAIR_999" } });
    expect(
      screen.getByText("No risk pairs match the current search or filter criteria."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Evidence breakdown ·/)).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Reset filters" })[0]!);
    expect(screen.getByText("Showing 1–10 of 12 matching pair(s)")).toBeInTheDocument();

    // Filter by severity = MEDIUM -> selects ZEBRA_UI+ZEBRA_PAY automatically
    fireEvent.change(screen.getByLabelText("Filter by severity"), {
      target: { value: "MEDIUM" },
    });
    expect(screen.getByText("Showing 1–1 of 1 matching pair(s)")).toBeInTheDocument();
    expect(screen.getByText(/Evidence breakdown · ZEBRA_UI \+ ZEBRA_PAY/)).toBeInTheDocument();

    // Reset, filter by test candidate = yes & shared state = yes
    fireEvent.click(screen.getAllByRole("button", { name: "Reset filters" })[0]!);
    fireEvent.change(screen.getByLabelText("Filter by test candidate"), {
      target: { value: "yes" },
    });
    expect(screen.getByText("Showing 1–2 of 2 matching pair(s)")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter by shared state"), {
      target: { value: "yes" },
    });
    expect(screen.getByText("Showing 1–1 of 1 matching pair(s)")).toBeInTheDocument();
    expect(screen.getByText("ALPHA_FLAG_01 + ALPHA_TARGET_01")).toBeInTheDocument();

    // Reset & Sort by score_asc and flag_asc
    fireEvent.click(screen.getAllByRole("button", { name: "Reset filters" })[0]!);
    fireEvent.change(screen.getByLabelText("Sort risk pairs"), {
      target: { value: "score_asc" },
    });
    const ascRows = screen.getAllByRole("row").slice(1);
    expect(ascRows[0]).toHaveTextContent("AAA_FIRST + AAA_SECOND");

    fireEvent.change(screen.getByLabelText("Sort risk pairs"), {
      target: { value: "flag_asc" },
    });
    const flagRows = screen.getAllByRole("row").slice(1);
    expect(flagRows[0]).toHaveTextContent("AAA_FIRST + AAA_SECOND");

    // Keyboard row selection (Enter on second row)
    fireEvent.keyDown(flagRows[1]!, { key: "Enter" });
    expect(
      screen.getByText(/Evidence breakdown · ALPHA_FLAG_01 \+ ALPHA_TARGET_01/),
    ).toBeInTheDocument();

    // Project switching resets search/filters/page/selection with zero Project A leakage
    fireEvent.change(screen.getByLabelText("Search risk pairs"), {
      target: { value: "ALPHA_FLAG_01" },
    });
    fireEvent.change(screen.getByLabelText("Active workspace"), {
      target: { value: projectB.project_id },
    });

    await waitFor(() => {
      expect(screen.getByText("BETA_FLAG_1 + BETA_FLAG_2")).toBeInTheDocument();
    });
    expect(screen.getByLabelText("Search risk pairs")).toHaveValue("");
    expect(screen.getByText(/Evidence breakdown · BETA_FLAG_1 \+ BETA_FLAG_2/)).toBeInTheDocument();
    expect(screen.queryByText(/ALPHA_FLAG_01/)).not.toBeInTheDocument();
  });
});
