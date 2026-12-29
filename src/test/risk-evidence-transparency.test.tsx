import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setAuthToken } from "@/lib/flaglens-api";
import type {
  FlagsResponse,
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

function makeProject(
  projectId: string,
  name: string,
  sourceType: "sample" | "uploaded",
): ProjectSummary {
  return {
    project_id: projectId,
    project_name: name,
    owner_id: "usr_alice",
    archive_filename: sourceType === "uploaded" ? `${projectId}.zip` : null,
    source_type: sourceType,
    execution_allowed: sourceType === "sample",
    upload_status: "accepted",
    uploaded_at: "2026-12-29T10:00:00Z",
    accepted_python_files: 3,
    accepted_files: ["orders.py", "views.py"],
    skipped_files: [],
    warnings: [],
    validation_errors: [],
    total_bytes: 1024,
    total_lines: 90,
    analysis_status: "completed",
    static_analysis_status: "Completed",
    runtime_verification_status: sourceType === "sample" ? "Executed" : "Not Executed",
    analyzed_at: "2026-12-29T10:01:00Z",
    analysis_error: null,
    evaluation: null,
  };
}

async function renderRisksPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const history = createMemoryHistory({ initialEntries: ["/risks"] });
  const router = createRouter({
    routeTree,
    history,
    context: { queryClient },
  });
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

function mockRisksEndpoints(project: ProjectSummary, risksPayload: RisksResponse) {
  setAuthToken("signed.token.alice");
  window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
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
    if (path === "/projects") {
      return jsonResponse({ total: 1, projects: [project] });
    }
    if (path === "/risks") return jsonResponse(risksPayload);
    return jsonResponse({ detail: "Not found" }, 404);
  });
}

describe("Frontend evidence transparency on /risks", () => {
  afterEach(() => {
    setAuthToken(null);
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders multi_flag_context, ORM/branch/async details, recommended_test_focus, ordering, and static-only disclaimers cleanly", async () => {
    const project = makeProject("proj_uploaded_ev", "Uploaded Evidence App", "uploaded");

    const richInteraction: RiskInteraction = {
      pair_id: "FLAG_A+FLAG_B",
      flags: ["FLAG_A", "FLAG_B"],
      risk_score: 70,
      risk_level: "HIGH",
      should_generate_tests: true,
      priority: 1,
      score_breakdown: {
        shared_function: 20,
        shared_state: 30,
        conditional_path: 10,
        exception_path: 10,
      },
      affected_modules: ["views.py", "orders.py"],
      affected_functions: ["initiate_upload", "sync_worker"],
      shared_symbols: ["orm:Build"],
      reachable_exceptions: ["RuntimeError: Conflicting build state"],
      evidence: [
        {
          evidence_id: "ev_003",
          signal_type: "SHARED_STATE",
          severity: "HIGH",
          points: 30,
          file_path: "views.py",
          function_name: "initiate_upload",
          line_number: 89,
          symbol: "orm:Build",
          involved_flags: ["FLAG_A", "FLAG_B"],
          graph_path: ["flag:FLAG_A", "function:views.py:initiate_upload", "flag:FLAG_B"],
          summary: "ORM write/read on Build across FLAG_A and FLAG_B.",
          details: {
            access_pattern: "ORM_WRITE_READ",
            database_layer: "django_orm",
            model: "Build",
            symbol: "orm:Build",
            orm_operation: "create",
            row_level_certainty: "unresolved_static",
            transaction_order_guaranteed: false,
            custom_analyzer_hint: "qs_chain_depth_2",
          },
        },
        {
          evidence_id: "ev_001",
          signal_type: "CONDITIONAL_PRECEDENCE",
          severity: "LOW",
          points: 0,
          file_path: "orders.py",
          function_name: "dispatch_order",
          line_number: 42,
          symbol: "dispatch_order",
          involved_flags: ["FLAG_A", "FLAG_B"],
          graph_path: ["flag:FLAG_A", "function:orders.py:dispatch_order", "flag:FLAG_B"],
          summary: "Mutually exclusive if/else branches in dispatch_order.",
          details: {
            precedence_kind: "if_else",
            suppression_kind: "mutually_exclusive_branch",
            confidence: "LOW",
            confidence_limitation: "Static AST cannot prove runtime toggle state.",
            suppressed_when: { FLAG_A: true, FLAG_B: true },
            why_it_matters: "Enabling FLAG_A selects the mutually exclusive branch.",
          },
        },
        {
          evidence_id: "ev_002",
          signal_type: "SHARED_FUNCTION",
          severity: "LOW",
          points: 10,
          file_path: "tasks.py",
          function_name: "trigger_async",
          line_number: 18,
          symbol: "sync_worker",
          involved_flags: ["FLAG_A", "FLAG_B"],
          graph_path: ["flag:FLAG_A", "function:tasks.py:sync_worker", "flag:FLAG_B"],
          summary: "Celery task dispatch links FLAG_A to FLAG_B.",
          details: {
            relationship: "async_task_dispatch",
            async_dispatch: true,
            execution_order_guaranteed: false,
            dispatchers: ["function:tasks.py:trigger_async"],
            targets: ["function:tasks.py:sync_worker"],
          },
        },
      ],
      multi_flag_context: {
        interaction_scope: "conditional_third_flag",
        requires_third_flag: true,
        condition_logic: "AND",
        required_conditions: [{ FLAG_A: true, FLAG_B: true, FLAG_C: true }],
        additional_required_flags: { FLAG_C: true },
        positive_guards: ["FLAG_C"],
        negative_guards: ["FLAG_DISABLED"],
        uncertain_conditions: ["Dynamic ORM queryset filter cannot resolve exact DB rows."],
        summary:
          "FLAG_A and FLAG_B alone are not sufficient; reaching fault also requires FLAG_C=True.",
      },
      recommended_test_focus: {
        entry_point: "views.py::initiate_upload",
        flag_assignments: { FLAG_A: true, FLAG_B: true },
        expected_failure_signals: ["RuntimeError: Conflicting build state"],
      },
    };

    const mediumInteraction: RiskInteraction = {
      pair_id: "FLAG_B+FLAG_C",
      flags: ["FLAG_B", "FLAG_C"],
      risk_score: 35,
      risk_level: "MEDIUM",
      should_generate_tests: false,
      priority: 2,
      score_breakdown: {
        shared_function: 20,
        shared_state: 15,
        conditional_path: 0,
        exception_path: 0,
      },
      affected_modules: ["views.py"],
      affected_functions: ["initiate_upload"],
      shared_symbols: ["orm:Build"],
      reachable_exceptions: [],
      evidence: [],
      recommended_test_focus: null,
      multi_flag_context: null,
    };

    mockRisksEndpoints(project, {
      schema_version: "1.0",
      generated_at: "2026-12-29T10:01:00Z",
      source_graph: "graph.json",
      total_flags: 3,
      total_pairs_analyzed: 2,
      summary: { high: 1, medium: 1, low: 0, test_candidates: 1 },
      risks: [richInteraction, mediumInteraction],
      warnings: [],
      limitations: [],
    });

    const { container } = await renderRisksPage();
    await waitFor(() => {
      expect(screen.getByText(/Evidence breakdown · FLAG_A \+ FLAG_B/)).toBeInTheDocument();
    });

    // Preserves existing HIGH/MEDIUM labels and 35/70 meter thresholds
    expect(screen.getAllByText("High risk").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Potential risk")).toBeInTheDocument();
    const meters = screen.getAllByRole("meter", { name: "Risk score" });
    expect(meters[0]?.firstElementChild).toHaveClass("bg-danger");
    expect(meters[1]?.firstElementChild).toHaveClass("bg-warning");

    // Evidence IDs and ordering preserved exactly (ev_003, ev_001, ev_002)
    const cards = Array.from(container.querySelectorAll("[data-evidence-id]"));
    expect(cards.map((el) => el.getAttribute("data-evidence-id"))).toEqual([
      "ev_003",
      "ev_001",
      "ev_002",
    ]);
    expect(screen.getByText("ev_003")).toBeInTheDocument();
    expect(screen.getByText("views.py:initiate_upload:89")).toBeInTheDocument();

    // Raw JSON / unfamiliar fields are hidden by default before expansion
    expect(screen.queryByText("qs_chain_depth_2")).not.toBeInTheDocument();
    expect(screen.queryByText(/row_level_certainty/)).not.toBeInTheDocument();

    // Expand all three evidence detail drawers
    const detailTriggers = screen.getAllByRole("button", { name: /Evidence details/i });
    expect(detailTriggers).toHaveLength(3);
    for (const btn of detailTriggers) {
      fireEvent.click(btn);
    }

    // ORM row uncertainty + transaction-order uncertainty
    expect(screen.getByText("Build (orm:Build) · operation: create")).toBeInTheDocument();
    expect(
      screen.getByText("Unresolved statically (same model class, not proven same DB rows)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Not guaranteed statically (runtime request/transaction order unknown)"),
    ).toBeInTheDocument();

    // Mutually exclusive branches + qualitative confidence without invented percentage
    expect(screen.getByText("Mutually exclusive branches (if / else)")).toBeInTheDocument();
    expect(screen.getByText("Static AST cannot prove runtime toggle state.")).toBeInTheDocument();

    // Async dispatch limitations
    expect(
      screen.getByText(
        /Queued async task dispatch; execution order and cross-process timing are not guaranteed/,
      ),
    ).toBeInTheDocument();

    // Technical details fallback reveals unfamiliar structured field only when opened
    expect(screen.queryByText("qs_chain_depth_2")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Technical details \(1 additional field\)/i }),
    );
    expect(screen.getByText("qs_chain_depth_2")).toBeInTheDocument();

    // Expand Additional Flag Conditions
    fireEvent.click(screen.getByRole("button", { name: /Additional Flag Conditions/i }));
    expect(
      screen.getByText(
        "FLAG_A and FLAG_B alone are not sufficient; reaching fault also requires FLAG_C=True.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("FLAG_C = True")).toBeInTheDocument();
    expect(screen.getByText("FLAG_A=True AND FLAG_B=True AND FLAG_C=True")).toBeInTheDocument();
    expect(
      screen.getByText("Dynamic ORM queryset filter cannot resolve exact DB rows."),
    ).toBeInTheDocument();

    // Expand Suggested Verification + verify uploaded static-only disclaimer & no execution buttons
    fireEvent.click(screen.getByRole("button", { name: /Suggested Verification/i }));
    expect(
      screen.getByText("Suggested verification based on static evidence; not an executed test."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Uploaded projects remain static-analysis-only; automated test execution is disabled.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("views.py::initiate_upload")).toBeInTheDocument();
    expect(screen.getByText("FLAG_A = True")).toBeInTheDocument();
    expect(screen.getByText("FLAG_B = True")).toBeInTheDocument();
    expect(
      screen.getAllByText("RuntimeError: Conflicting build state").length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.queryByRole("button", { name: /Generate Tests|Execute Tests/i }),
    ).not.toBeInTheDocument();

    // Never invent any confidence percentages anywhere on the page
    const detailPanel = screen
      .getByText(/Evidence breakdown · FLAG_A \+ FLAG_B/)
      .closest("section");
    expect(detailPanel?.textContent ?? "").not.toMatch(/\b\d+\s*%/);
  });

  it("hides Additional Flag Conditions and Suggested Verification when backend omits multi_flag_context and recommended_test_focus", async () => {
    const project = makeProject("proj_plain", "Plain App", "sample");

    const plainLow: RiskInteraction = {
      pair_id: "FLAG_X+FLAG_Y",
      flags: ["FLAG_X", "FLAG_Y"],
      risk_score: 10,
      risk_level: "LOW",
      should_generate_tests: false,
      priority: null,
      score_breakdown: {
        shared_function: 10,
        shared_state: 0,
        conditional_path: 0,
        exception_path: 0,
      },
      affected_modules: ["plain.py"],
      affected_functions: ["orchestrate"],
      shared_symbols: [],
      reachable_exceptions: [],
      evidence: [
        {
          evidence_id: "ev_001",
          signal_type: "SHARED_FUNCTION",
          severity: "LOW",
          points: 10,
          file_path: "plain.py",
          function_name: "orchestrate",
          line_number: 12,
          symbol: "orchestrate",
          involved_flags: ["FLAG_X", "FLAG_Y"],
          graph_path: ["flag:FLAG_X", "function:plain.py:orchestrate", "flag:FLAG_Y"],
          summary: "Both flags execute inside orchestrate.",
          details: {},
        },
      ],
      recommended_test_focus: null,
      multi_flag_context: null,
    };

    mockRisksEndpoints(project, {
      schema_version: "1.0",
      generated_at: "2026-12-29T10:01:00Z",
      source_graph: "graph.json",
      total_flags: 2,
      total_pairs_analyzed: 1,
      summary: { high: 0, medium: 0, low: 1, test_candidates: 0 },
      risks: [plainLow],
      warnings: [],
      limitations: [],
    });

    await renderRisksPage();
    await waitFor(() => {
      expect(screen.getByText(/Evidence breakdown · FLAG_X \+ FLAG_Y/)).toBeInTheDocument();
    });

    expect(screen.getAllByText("Low").length).toBeGreaterThanOrEqual(2);
    expect(
      screen.queryByRole("button", { name: /Additional Flag Conditions/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Suggested Verification/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Evidence details/i })).not.toBeInTheDocument();
  });

  it("fetches /flags automatically on direct navigation to /risks and browser refresh with empty cache", async () => {
    const project = makeProject("proj_direct_risks", "Direct Risks App", "uploaded");

    const interactionWithoutMultiFlag: RiskInteraction = {
      pair_id: "FLAG_D+FLAG_E",
      flags: ["FLAG_D", "FLAG_E"],
      risk_score: 70,
      risk_level: "HIGH",
      should_generate_tests: false,
      priority: 1,
      score_breakdown: {
        shared_function: 20,
        shared_state: 30,
        conditional_path: 10,
        exception_path: 10,
      },
      affected_modules: ["views.py"],
      affected_functions: ["checkout"],
      shared_symbols: ["orm:Order"],
      reachable_exceptions: [],
      evidence: [
        {
          evidence_id: "ev_direct_1",
          signal_type: "SHARED_STATE",
          severity: "HIGH",
          points: 30,
          file_path: "views.py",
          function_name: "checkout",
          line_number: 44,
          symbol: "orm:Order",
          involved_flags: ["FLAG_D", "FLAG_E"],
          graph_path: ["flag:FLAG_D", "function:views.py:checkout", "flag:FLAG_E"],
          summary: "ORM write on Order under FLAG_D and FLAG_E.",
          details: {
            access_pattern: "ORM_WRITE_WRITE",
            database_layer: "django_orm",
            model: "Order",
            symbol: "orm:Order",
          },
        },
      ],
      recommended_test_focus: {
        entry_point: "views.py::checkout",
        flag_assignments: { FLAG_D: true, FLAG_E: true },
        expected_failure_signals: [],
      },
      multi_flag_context: null,
    };

    const flagsPayload: FlagsResponse = {
      project_id: project.project_id,
      total: 2,
      flags: ["FLAG_D", "FLAG_E"],
      usages: [
        { flag_name: "FLAG_D", file_name: "views.py", function_name: "checkout", line_number: 40 },
        { flag_name: "FLAG_E", file_name: "views.py", function_name: "checkout", line_number: 44 },
      ],
      warnings: [],
      unsupported_patterns: [
        {
          file_name: "views.py",
          line_number: 51,
          pattern: "dynamic_flag_name",
          summary: "views.py:51 dynamic_flag_name (is_enabled(flag_name))",
        },
        {
          file_name: "unrelated.py",
          line_number: 12,
          pattern: "dynamic_flag_name",
          summary: "unrelated.py:12 should be filtered out",
        },
      ],
    };

    const risksPayload: RisksResponse = {
      schema_version: "1.0",
      generated_at: "2026-12-29T10:01:00Z",
      source_graph: "graph.json",
      total_flags: 2,
      total_pairs_analyzed: 1,
      summary: { high: 1, medium: 0, low: 0, test_candidates: 0 },
      risks: [interactionWithoutMultiFlag],
      warnings: [],
      limitations: [],
    };

    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

    let flagsFetchCount = 0;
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
      if (path === "/risks") return jsonResponse(risksPayload);
      if (path === "/flags") {
        flagsFetchCount += 1;
        return jsonResponse(flagsPayload);
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    // Initial direct navigation to /risks with empty QueryClient
    const firstRender = await renderRisksPage();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Additional Flag Conditions/i }),
      ).toBeInTheDocument();
    });
    expect(flagsFetchCount).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /Additional Flag Conditions/i }));
    expect(
      screen.getByText("views.py:51 dynamic_flag_name (is_enabled(flag_name))"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/unrelated\.py:12/)).not.toBeInTheDocument();

    // Evidence details, thresholds, and uploaded static-only notice remain intact
    expect(screen.getAllByText("High risk").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("meter", { name: "Risk score" }).firstElementChild).toHaveClass(
      "bg-danger",
    );
    fireEvent.click(screen.getByRole("button", { name: /Evidence details/i }));
    expect(screen.getByText("Order (orm:Order)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Suggested Verification/i }));
    expect(
      screen.getByText(
        "Uploaded projects remain static-analysis-only; automated test execution is disabled.",
      ),
    ).toBeInTheDocument();

    // Simulate browser refresh with a brand-new empty QueryClient and persisted sessionStorage
    firstRender.unmount();
    await renderRisksPage();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Additional Flag Conditions/i }),
      ).toBeInTheDocument();
    });
    expect(flagsFetchCount).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: /Additional Flag Conditions/i }));
    expect(
      screen.getByText("views.py:51 dynamic_flag_name (is_enabled(flag_name))"),
    ).toBeInTheDocument();
  });

  it("reuses cached /flags metadata without duplicate network requests when navigating to /risks", async () => {
    const project = makeProject("proj_cached_flags", "Cached Flags App", "uploaded");

    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

    let flagsFetchCount = 0;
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
      if (path === "/flags") {
        flagsFetchCount += 1;
        return jsonResponse({
          project_id: project.project_id,
          total: 2,
          flags: ["FLAG_C1", "FLAG_C2"],
          usages: [
            { flag_name: "FLAG_C1", file_name: "billing.py", function_name: "run", line_number: 8 },
            {
              flag_name: "FLAG_C2",
              file_name: "billing.py",
              function_name: "run",
              line_number: 11,
            },
          ],
          unsupported_patterns: [
            {
              file_name: "billing.py",
              line_number: 19,
              pattern: "dynamic_flag_name",
              summary: "billing.py:19 cached unsupported pattern",
            },
          ],
        });
      }
      if (path === "/risks") {
        return jsonResponse({
          schema_version: "1.0",
          generated_at: "2026-12-29T10:01:00Z",
          source_graph: "graph.json",
          total_flags: 2,
          total_pairs_analyzed: 1,
          summary: { high: 0, medium: 1, low: 0, test_candidates: 0 },
          risks: [
            {
              pair_id: "FLAG_C1+FLAG_C2",
              flags: ["FLAG_C1", "FLAG_C2"],
              risk_score: 35,
              risk_level: "MEDIUM",
              should_generate_tests: false,
              priority: 1,
              score_breakdown: {
                shared_function: 20,
                shared_state: 15,
                conditional_path: 0,
                exception_path: 0,
              },
              affected_modules: ["billing.py"],
              affected_functions: ["run"],
              shared_symbols: ["total_due"],
              reachable_exceptions: [],
              evidence: [],
              recommended_test_focus: null,
              multi_flag_context: null,
            },
          ],
          warnings: [],
          limitations: [],
        });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const history = createMemoryHistory({ initialEntries: ["/flags"] });
    const router = createRouter({ routeTree, history, context: { queryClient } });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("FLAG_C1")).toBeInTheDocument();
    });
    expect(flagsFetchCount).toBe(1);

    await act(async () => {
      await router.navigate({ to: "/risks" });
    });

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Additional Flag Conditions/i }),
      ).toBeInTheDocument();
    });
    expect(flagsFetchCount).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /Additional Flag Conditions/i }));
    expect(screen.getByText("billing.py:19 cached unsupported pattern")).toBeInTheDocument();
  });

  it("isolates /flags unsupported_patterns when switching projects on /risks", async () => {
    const projectA = makeProject("proj_iso_a", "Isolation Alpha", "uploaded");
    const projectB = makeProject("proj_iso_b", "Isolation Beta", "uploaded");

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
        if (pid === projectA.project_id) {
          return jsonResponse({
            project_id: projectA.project_id,
            total: 2,
            flags: ["ALPHA_1", "ALPHA_2"],
            usages: [],
            unsupported_patterns: [
              {
                file_name: "alpha.py",
                line_number: 7,
                pattern: "dynamic_flag_name",
                summary: "alpha.py:7 alpha-only unsupported pattern",
              },
            ],
          });
        }
        return jsonResponse({
          project_id: projectB.project_id,
          total: 2,
          flags: ["BETA_1", "BETA_2"],
          usages: [],
          unsupported_patterns: [
            {
              file_name: "beta.py",
              line_number: 22,
              pattern: "dynamic_flag_name",
              summary: "beta.py:22 beta-only unsupported pattern",
            },
          ],
        });
      }
      if (path === "/risks") {
        if (pid === projectA.project_id) {
          return jsonResponse({
            schema_version: "1.0",
            generated_at: "2026-12-29T10:01:00Z",
            source_graph: "graph.json",
            total_flags: 2,
            total_pairs_analyzed: 1,
            summary: { high: 0, medium: 1, low: 0, test_candidates: 0 },
            risks: [
              {
                pair_id: "ALPHA_1+ALPHA_2",
                flags: ["ALPHA_1", "ALPHA_2"],
                risk_score: 40,
                risk_level: "MEDIUM",
                should_generate_tests: false,
                priority: 1,
                score_breakdown: {
                  shared_function: 20,
                  shared_state: 20,
                  conditional_path: 0,
                  exception_path: 0,
                },
                affected_modules: ["alpha.py"],
                affected_functions: ["run_alpha"],
                shared_symbols: [],
                reachable_exceptions: [],
                evidence: [],
                recommended_test_focus: null,
                multi_flag_context: null,
              },
            ],
            warnings: [],
            limitations: [],
          });
        }
        return jsonResponse({
          schema_version: "1.0",
          generated_at: "2026-12-29T10:01:00Z",
          source_graph: "graph.json",
          total_flags: 2,
          total_pairs_analyzed: 1,
          summary: { high: 0, medium: 1, low: 0, test_candidates: 0 },
          risks: [
            {
              pair_id: "BETA_1+BETA_2",
              flags: ["BETA_1", "BETA_2"],
              risk_score: 40,
              risk_level: "MEDIUM",
              should_generate_tests: false,
              priority: 1,
              score_breakdown: {
                shared_function: 20,
                shared_state: 20,
                conditional_path: 0,
                exception_path: 0,
              },
              affected_modules: ["beta.py"],
              affected_functions: ["run_beta"],
              shared_symbols: [],
              reachable_exceptions: [],
              evidence: [],
              recommended_test_focus: null,
              multi_flag_context: null,
            },
          ],
          warnings: [],
          limitations: [],
        });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    await renderRisksPage();
    await waitFor(() => {
      expect(screen.getByText(/Evidence breakdown · ALPHA_1 \+ ALPHA_2/)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Additional Flag Conditions/i }),
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Additional Flag Conditions/i }));
    expect(screen.getByText("alpha.py:7 alpha-only unsupported pattern")).toBeInTheDocument();

    // Switch to Project Beta and confirm Project Alpha's pattern does not leak
    fireEvent.change(screen.getByLabelText("Active workspace"), {
      target: { value: projectB.project_id },
    });

    await waitFor(() => {
      expect(screen.getByText(/Evidence breakdown · BETA_1 \+ BETA_2/)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Additional Flag Conditions/i }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText("alpha.py:7 alpha-only unsupported pattern")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Additional Flag Conditions/i }));
    expect(screen.getByText("beta.py:22 beta-only unsupported pattern")).toBeInTheDocument();
  });

  it("does not block risk details while optional /flags metadata is loading and handles failure non-blockingly", async () => {
    const project = makeProject("proj_async_flags", "Async Flags App", "uploaded");

    const risksPayload: RisksResponse = {
      schema_version: "1.0",
      generated_at: "2026-12-29T10:01:00Z",
      source_graph: "graph.json",
      total_flags: 2,
      total_pairs_analyzed: 1,
      summary: { high: 1, medium: 0, low: 0, test_candidates: 0 },
      risks: [
        {
          pair_id: "FLAG_L1+FLAG_L2",
          flags: ["FLAG_L1", "FLAG_L2"],
          risk_score: 75,
          risk_level: "HIGH",
          should_generate_tests: false,
          priority: 1,
          score_breakdown: {
            shared_function: 25,
            shared_state: 30,
            conditional_path: 10,
            exception_path: 10,
          },
          affected_modules: ["service.py"],
          affected_functions: ["process"],
          shared_symbols: ["orm:Invoice"],
          reachable_exceptions: [],
          evidence: [
            {
              evidence_id: "ev_nonblock_1",
              signal_type: "SHARED_STATE",
              severity: "HIGH",
              points: 30,
              file_path: "service.py",
              function_name: "process",
              line_number: 30,
              symbol: "orm:Invoice",
              involved_flags: ["FLAG_L1", "FLAG_L2"],
              graph_path: ["flag:FLAG_L1", "function:service.py:process", "flag:FLAG_L2"],
              summary: "ORM write on Invoice.",
              details: { model: "Invoice", database_layer: "django_orm" },
            },
          ],
          recommended_test_focus: {
            entry_point: "service.py::process",
            flag_assignments: { FLAG_L1: true, FLAG_L2: true },
            expected_failure_signals: [],
          },
          multi_flag_context: null,
        },
      ],
      warnings: [],
      limitations: [],
    };

    let resolveFlags!: (value: Response) => void;
    const deferredFlags = new Promise<Response>((resolve) => {
      resolveFlags = resolve;
    });

    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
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
      if (path === "/risks") return jsonResponse(risksPayload);
      if (path === "/flags") return deferredFlags;
      return jsonResponse({ detail: "Not found" }, 404);
    });

    // 1. Loading state: risk findings render immediately without waiting on /flags
    const loadingRender = await renderRisksPage();
    await waitFor(() => {
      expect(screen.getByText(/Evidence breakdown · FLAG_L1 \+ FLAG_L2/)).toBeInTheDocument();
    });
    expect(screen.getAllByText("High risk").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("ev_nonblock_1")).toBeInTheDocument();
    expect(
      screen.getByText("Loading optional flag metadata for unsupported static patterns..."),
    ).toBeInTheDocument();

    // Resolve deferred /flags and confirm loading notice clears and pattern loads
    await act(async () => {
      resolveFlags(
        jsonResponse({
          project_id: project.project_id,
          total: 2,
          flags: ["FLAG_L1", "FLAG_L2"],
          usages: [],
          unsupported_patterns: [
            {
              file_name: "service.py",
              line_number: 61,
              pattern: "dynamic_flag_name",
              summary: "service.py:61 delayed unsupported pattern",
            },
          ],
        }),
      );
    });

    await waitFor(() => {
      expect(
        screen.queryByText("Loading optional flag metadata for unsupported static patterns..."),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Additional Flag Conditions/i }),
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Additional Flag Conditions/i }));
    expect(screen.getByText("service.py:61 delayed unsupported pattern")).toBeInTheDocument();

    // 2. Failure state: GET /flags returns 500; risk findings remain intact with non-blocking notice
    loadingRender.unmount();
    fetchSpy.mockImplementation(async (input) => {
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
      if (path === "/risks") return jsonResponse(risksPayload);
      if (path === "/flags") return jsonResponse({ detail: "Flags unavailable" }, 500);
      return jsonResponse({ detail: "Not found" }, 404);
    });

    await renderRisksPage();
    await waitFor(() => {
      expect(screen.getByText(/Evidence breakdown · FLAG_L1 \+ FLAG_L2/)).toBeInTheDocument();
      expect(
        screen.getByText(/Optional flag metadata unavailable \(GET \/flags failed\)/),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText("High risk").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("ev_nonblock_1")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Additional Flag Conditions/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/delayed unsupported pattern/)).not.toBeInTheDocument();
  });
});
