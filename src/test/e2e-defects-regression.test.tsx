import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AsyncAnalysisJobProvider } from "@/components/flaglens/async-job-provider";
import { ProjectProvider } from "@/components/flaglens/project-context";
import { ProjectUploadPanel } from "@/components/flaglens/project-upload-panel";
import { PageHeading } from "@/components/flaglens/visuals";
import { flaglensKeys } from "@/hooks/use-flaglens";
import { SAMPLE_PROJECT_ID, setAuthToken } from "@/lib/flaglens-api";
import type {
  AnalyzeResponse,
  ExplanationsResponse,
  FlagsResponse,
  GraphResponse,
  ProjectSummary,
  RisksResponse,
  UploadProjectResponse,
  VerificationResultsResponse,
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
  overrides?: Partial<ProjectSummary>,
): ProjectSummary {
  const sourceType = overrides?.source_type ?? "uploaded";
  return {
    project_id: projectId,
    project_name: name,
    owner_id: "usr_alice",
    archive_filename: sourceType === "uploaded" ? `${projectId}.zip` : null,
    source_type: sourceType,
    execution_allowed: sourceType === "sample",
    upload_status: sourceType === "sample" ? "bundled" : "accepted",
    uploaded_at: sourceType === "sample" ? null : "2026-12-30T10:00:00Z",
    accepted_python_files: 2,
    accepted_files: ["checkout.py", "flags.py"],
    skipped_files: [],
    warnings: [],
    validation_errors: [],
    total_bytes: 1024,
    total_lines: 64,
    analysis_status: "completed",
    static_analysis_status: "Completed",
    runtime_verification_status: sourceType === "sample" ? "Executed" : "Not Executed",
    analyzed_at: "2026-12-30T10:01:00Z",
    analysis_error: null,
    evaluation: null,
    ...overrides,
  };
}

function makeFlagsPayload(
  projectId: string,
  flags = ["NEW_PAYMENT", "NEW_CHECKOUT"],
): FlagsResponse {
  return {
    project_id: projectId,
    total: flags.length,
    flags,
    usages: flags.map((flagName, idx) => ({
      flag_name: flagName,
      file_name: "checkout.py",
      function_name: "checkout",
      line_number: 10 + idx * 5,
    })),
    warnings: [],
    syntax_errors: [],
    unsupported_patterns: [],
  };
}

function makeGraphPayload(): GraphResponse {
  return {
    nodes: [
      { id: "file:checkout.py", kind: "file", label: "checkout.py" },
      { id: "flag:NEW_PAYMENT", kind: "flag", label: "NEW_PAYMENT" },
      { id: "flag:NEW_CHECKOUT", kind: "flag", label: "NEW_CHECKOUT" },
      {
        id: "function:checkout.py:checkout",
        kind: "function",
        label: "checkout",
        file: "checkout.py",
      },
    ],
    edges: [
      { source: "flag:NEW_PAYMENT", target: "function:checkout.py:checkout", relation: "checks" },
      { source: "flag:NEW_CHECKOUT", target: "function:checkout.py:checkout", relation: "checks" },
    ],
    shared_variables: [
      { name: "cart_state", functions: [{ name: "checkout", file: "checkout.py" }] },
    ],
  };
}

function makeRisksPayload(): RisksResponse {
  return {
    schema_version: "1.0",
    generated_at: "2026-12-30T10:01:00Z",
    source_graph: "graph.json",
    total_flags: 2,
    total_pairs_analyzed: 1,
    summary: { high: 0, medium: 1, low: 0, test_candidates: 0 },
    risks: [
      {
        pair_id: "NEW_CHECKOUT+NEW_PAYMENT",
        flags: ["NEW_CHECKOUT", "NEW_PAYMENT"],
        risk_score: 50,
        risk_level: "MEDIUM",
        should_generate_tests: false,
        priority: 1,
        score_breakdown: {
          shared_function: 0,
          shared_state: 25,
          conditional_path: 0,
          exception_path: 25,
        },
        affected_modules: ["checkout.py"],
        affected_functions: ["checkout"],
        shared_symbols: ["cart_state"],
        reachable_exceptions: ["RuntimeError: Payment token missing"],
        evidence: [],
        recommended_test_focus: null,
        multi_flag_context: null,
      },
    ],
  };
}

function makeExplanationsPayload(): ExplanationsResponse {
  return {
    schema_version: "1.0",
    generated_at: "2026-12-30T10:01:00Z",
    source_risks: "risks.json",
    source_results: null,
    total_explanations: 1,
    explanations: [
      {
        pair_id: "NEW_CHECKOUT+NEW_PAYMENT",
        flags: ["NEW_CHECKOUT", "NEW_PAYMENT"],
        risk_level: "MEDIUM",
        risk_score: 50,
        verification_status: "NOT_EXECUTED",
        test_status: null,
        exception: null,
        shared_symbols: ["cart_state"],
        affected_modules: ["checkout.py"],
        affected_functions: ["checkout"],
        explanation: "Static shared state interaction detected.",
        evidence_highlights: ["cart_state"],
      },
    ],
  };
}

function makeSampleResultsPayload(): VerificationResultsResponse {
  return {
    schema_version: "1.0",
    executed_at: "2026-12-30T10:02:00Z",
    project_id: SAMPLE_PROJECT_ID,
    project_name: "Sample E-Commerce App",
    source_type: "sample",
    static_analysis_status: "Completed",
    runtime_verification_status: "Executed",
    execution_allowed: true,
    summary: { total: 3, passed: 2, failed: 1, confirmed_failures: 1 },
    results: [
      {
        kind: "interaction",
        pair: ["NEW_PAYMENT", "NEW_ORDER_FLOW"],
        flags: ["NEW_PAYMENT", "NEW_ORDER_FLOW"],
        test_name: "test_new_payment_new_order_flow",
        test_file: "generated_tests/test_new_payment_new_order_flow.py",
        entry_point: "checkout.py::checkout",
        status: "FAIL",
        pytest_status: "PASSED",
        verification_status: "CONFIRMED_FAILURE",
        exception_type: "RuntimeError",
        exception_message: "Payment token missing",
        traceback: "Traceback (most recent call last): RuntimeError: Payment token missing",
        duration: 0.002,
      },
      {
        kind: "baseline",
        pair: ["NEW_PAYMENT"],
        flags: ["NEW_PAYMENT"],
        test_name: "test_baseline_new_payment",
        test_file: "generated_tests/test_baseline_new_payment.py",
        entry_point: "checkout.py::checkout",
        status: "PASS",
        pytest_status: "PASSED",
        verification_status: "BASELINE_PASS",
        exception_type: null,
        exception_message: null,
        traceback: null,
        duration: 0.001,
      },
      {
        kind: "baseline",
        pair: ["DISCOUNT_ENGINE"],
        flags: ["DISCOUNT_ENGINE"],
        test_name: "test_baseline_discount_engine",
        test_file: "generated_tests/test_baseline_discount_engine.py",
        entry_point: "discount.py::apply_discount",
        status: "PASS",
        pytest_status: "PASSED",
        verification_status: "BASELINE_PASS",
        exception_type: null,
        exception_message: null,
        traceback: null,
        duration: 0.001,
      },
    ],
  };
}

function makeAnalyzeResponse(projectId: string, projectName: string): AnalyzeResponse {
  return {
    status: "analyzed",
    project_id: projectId,
    project_name: projectName,
    source_type: "uploaded",
    source_dir: `workspace://${projectId}/source`,
    static_analysis_status: "Completed",
    runtime_verification_status: "Not Executed",
    flags_discovered: 2,
    flags: ["NEW_PAYMENT", "NEW_CHECKOUT"],
    graph: { nodes: 4, edges: 2, shared_variables: 1 },
    risks: { high: 0, medium: 1, low: 0, test_candidates: 0 },
    warnings: [],
    evaluation: {
      project_id: projectId,
      source_type: "uploaded",
      analysis_time_ms: 15,
      python_files: 2,
      total_lines: 64,
      project_size_bytes: 1024,
      flags_detected: 2,
      flag_usages: 2,
      pairs_analyzed: 1,
      graph_nodes: 4,
      graph_edges: 2,
      shared_variables: 1,
      risk_summary: { high: 0, medium: 1, low: 0, test_candidates: 0 },
      syntax_errors: [],
      unsupported_patterns: [],
      unsupported_constructs: [],
      warnings: [],
      limitations: [],
    },
  };
}

async function renderRoutedApp(initialPath: "/" | "/risks" | "/results") {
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

function mockAuthenticatedUser(
  handler: (path: string, method: string, init?: RequestInit) => Promise<Response> | Response,
) {
  setAuthToken("valid.token");
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const path = new URL(String(input)).pathname;
    const method = (init?.method ?? "GET").toUpperCase();
    if (path === "/auth/config") {
      return jsonResponse({
        auth_required: true,
        auth_ready: true,
        registration_enabled: true,
        session_ttl_seconds: 86400,
      });
    }
    if (path === "/auth/me") {
      return jsonResponse({
        user: { user_id: "usr_alice", username: "alice" },
        session: { sid: "sid_1", expires_at: "2099-01-01T00:00:00Z" },
      });
    }
    if (path === "/health") {
      return jsonResponse({ status: "ok" });
    }
    return handler(path, method, init);
  });
}

describe("FlagLens E2E defect regression tests", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    setAuthToken(null);
  });

  it("wraps PageHeading actions inside 375px mobile container and preserves desktop structure without horizontal overflow", async () => {
    const { unmount } = render(
      <PageHeading
        eyebrow="Source code / analysis pipeline"
        title="Analysis summary"
        description="Upload a Python project (.zip) and inspect interactions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button">Analyze Project</button>
            <button type="button">Analyze Async</button>
            <button type="button">View Flags</button>
          </div>
        }
      />,
    );

    const actionsWrapper = screen.getByRole("button", { name: "Analyze Project" }).parentElement
      ?.parentElement;
    expect(actionsWrapper).not.toBeNull();
    expect(actionsWrapper?.className).toContain("flex-wrap");
    expect(actionsWrapper?.className).toContain("min-w-0");
    expect(actionsWrapper?.className).toContain("max-w-full");
    expect(actionsWrapper?.className).not.toContain("shrink-0");
    unmount();

    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { value: 375, configurable: true });
    try {
      const sampleProject = makeProject(SAMPLE_PROJECT_ID, "Sample E-Commerce App", {
        source_type: "sample",
      });
      mockAuthenticatedUser((path) => {
        if (path === "/projects") return jsonResponse({ total: 1, projects: [sampleProject] });
        if (path === "/flags") return jsonResponse(makeFlagsPayload(SAMPLE_PROJECT_ID));
        if (path === "/graph") return jsonResponse(makeGraphPayload());
        if (path === "/risks") return jsonResponse(makeRisksPayload());
        if (path === "/explanations") return jsonResponse(makeExplanationsPayload());
        if (path === "/results") return jsonResponse(makeSampleResultsPayload());
        return jsonResponse({ detail: "Not found" }, 404);
      });

      const routed = await renderRoutedApp("/risks");
      await waitFor(() => {
        expect(screen.getByRole("button", { name: /Analyze Async/i })).toBeInTheDocument();
      });
      const risksButtonsContainer = screen.getByRole("button", {
        name: /Analyze Async/i,
      }).parentElement;
      const risksWrapper = risksButtonsContainer?.parentElement;
      expect(risksButtonsContainer?.className).toContain("flex-wrap");
      expect(risksWrapper?.className).toContain("flex-wrap");
      expect(risksWrapper?.className).toContain("min-w-0");
      expect(risksWrapper?.className).toContain("max-w-full");
      expect(risksWrapper?.className).not.toContain("shrink-0");
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        document.documentElement.clientWidth,
      );
      routed.unmount();
    } finally {
      Object.defineProperty(window, "innerWidth", {
        value: originalInnerWidth,
        configurable: true,
      });
    }
  });

  it("updates project status to Completed on upload auto-analysis without duplicate POST /analyze calls", async () => {
    const uploadedId = "proj_auto_ok";
    const pendingMeta = makeProject(uploadedId, "Auto Checkout App", {
      analysis_status: "pending",
      static_analysis_status: "Pending",
      analyzed_at: null,
    });
    const completedMeta = makeProject(uploadedId, "Auto Checkout App", {
      analysis_status: "completed",
      static_analysis_status: "Completed",
    });

    let uploaded = false;
    let analyzeDone = false;
    let analyzeCalls = 0;

    let resolvePendingProjects!: (resp: Response) => void;
    let releaseFirstProjectsAfterUpload = false;

    mockAuthenticatedUser(async (path, method) => {
      if (path === "/projects") {
        if (releaseFirstProjectsAfterUpload && !analyzeDone) {
          releaseFirstProjectsAfterUpload = false;
          // Delay a stale "Pending" /projects response that started before /analyze completed
          return new Promise<Response>((resolve) => {
            resolvePendingProjects = resolve;
          });
        }
        if (!uploaded) return jsonResponse({ total: 0, projects: [] });
        return jsonResponse({ total: 1, projects: [analyzeDone ? completedMeta : pendingMeta] });
      }
      if (path === "/projects/upload" && method === "POST") {
        uploaded = true;
        releaseFirstProjectsAfterUpload = true;
        const uploadResp: UploadProjectResponse = {
          project_id: uploadedId,
          project_name: "Auto Checkout App",
          archive_filename: "auto.zip",
          source_type: "uploaded",
          upload_status: "accepted",
          accepted_python_files: 2,
          accepted_files: ["checkout.py", "flags.py"],
          skipped_files: [],
          warnings: [],
          validation_errors: [],
          analysis_status: "pending",
        };
        return jsonResponse(uploadResp);
      }
      if (path === "/analyze" && method === "POST") {
        analyzeCalls += 1;
        analyzeDone = true;
        return jsonResponse(makeAnalyzeResponse(uploadedId, "Auto Checkout App"));
      }
      if (path === "/flags") return jsonResponse(makeFlagsPayload(uploadedId));
      if (path === "/graph") return jsonResponse(makeGraphPayload());
      if (path === "/risks") return jsonResponse(makeRisksPayload());
      if (path === "/explanations") return jsonResponse(makeExplanationsPayload());
      if (path === "/results") {
        return jsonResponse({
          project_id: uploadedId,
          source_type: "uploaded",
          execution_allowed: false,
          static_analysis_status: "Completed",
          runtime_verification_status: "Not Executed",
          summary: null,
          results: [],
        });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    await renderRoutedApp("/");
    await waitFor(() => {
      expect(screen.getByLabelText("Select Python project ZIP archive")).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText("Select Python project ZIP archive");
    const zipFile = new File(["zip-bytes"], "auto.zip", { type: "application/zip" });
    fireEvent.change(fileInput, { target: { files: [zipFile] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload Project" }));

    await waitFor(() => {
      expect(analyzeCalls).toBe(1);
    });

    await act(async () => {
      resolvePendingProjects?.(jsonResponse({ total: 1, projects: [pendingMeta] }));
    });

    await waitFor(() => {
      expect(screen.getByText(/^Static Analysis: Completed$/)).toBeInTheDocument();
    });

    const workspaceHeading = screen
      .getByText("Active Project Workspace")
      .closest("div")?.parentElement;
    expect(workspaceHeading).not.toBeNull();
    await waitFor(() => {
      expect(within(workspaceHeading as HTMLElement).getByText("Completed")).toBeInTheDocument();
    });
    expect(analyzeCalls).toBe(1);
  });

  it("surfaces failure status cleanly and avoids duplicate POST /analyze requests while in flight", async () => {
    const uploadedId = "proj_auto_fail";
    const pendingMeta = makeProject(uploadedId, "Broken App", {
      analysis_status: "pending",
      static_analysis_status: "Pending",
      analyzed_at: null,
    });
    const failedMeta = makeProject(uploadedId, "Broken App", {
      analysis_status: "failed",
      static_analysis_status: "Failed",
      analysis_error: "Simulated analyzer failure",
    });

    let uploaded = false;
    let analyzeFailed = false;
    let analyzeCalls = 0;
    let resolveAnalyze!: (resp: Response) => void;

    mockAuthenticatedUser((path, method) => {
      if (path === "/projects") {
        if (!uploaded) return jsonResponse({ total: 0, projects: [] });
        return jsonResponse({ total: 1, projects: [analyzeFailed ? failedMeta : pendingMeta] });
      }
      if (path === "/projects/upload" && method === "POST") {
        uploaded = true;
        return jsonResponse({
          project_id: uploadedId,
          project_name: "Broken App",
          archive_filename: "broken.zip",
          source_type: "uploaded",
          upload_status: "accepted",
          accepted_python_files: 2,
          accepted_files: ["checkout.py", "flags.py"],
          skipped_files: [],
          warnings: [],
          validation_errors: [],
          analysis_status: "pending",
        });
      }
      if (path === "/analyze" && method === "POST") {
        analyzeCalls += 1;
        return new Promise<Response>((resolve) => {
          resolveAnalyze = resolve;
        });
      }
      if (path === "/results") {
        return jsonResponse({
          project_id: uploadedId,
          source_type: "uploaded",
          execution_allowed: false,
          static_analysis_status: analyzeFailed ? "Failed" : "Pending",
          runtime_verification_status: "Not Executed",
          summary: null,
          results: [],
        });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    await renderRoutedApp("/");
    await waitFor(() => {
      expect(screen.getByLabelText("Select Python project ZIP archive")).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText("Select Python project ZIP archive");
    fireEvent.change(fileInput, {
      target: { files: [new File(["zip"], "broken.zip", { type: "application/zip" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload Project" }));

    await waitFor(() => {
      expect(analyzeCalls).toBe(1);
    });

    // Analyze Project button shares the in-flight mutation and prevents duplicate triggers
    expect(screen.getByRole("button", { name: /Analyzing.../i })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Analyzing.../i }));
    expect(analyzeCalls).toBe(1);

    analyzeFailed = true;
    await act(async () => {
      resolveAnalyze(jsonResponse({ detail: "Simulated analyzer failure" }, 500));
    });

    await waitFor(() => {
      expect(screen.getByText("Project analysis failed")).toBeInTheDocument();
      expect(screen.getByText(/Simulated analyzer failure/)).toBeInTheDocument();
    });
    const workspaceHeading = screen
      .getByText("Active Project Workspace")
      .closest("div")?.parentElement;
    expect(within(workspaceHeading as HTMLElement).getByText("Failed")).toBeInTheDocument();
    expect(analyzeCalls).toBe(1);
  });

  it("aborts/ignores pending project A analysis when user switches to project B", async () => {
    const projectA = makeProject("proj_a", "Project Alpha", {
      analysis_status: "pending",
      static_analysis_status: "Pending",
    });
    const projectB = makeProject("proj_b", "Project Beta");

    let resolveAnalyzeA!: (resp: Response) => void;

    mockAuthenticatedUser((path, method, init) => {
      if (path === "/projects") {
        return jsonResponse({ total: 2, projects: [projectA, projectB] });
      }
      if (path === "/analyze" && method === "POST") {
        return new Promise<Response>((resolve, reject) => {
          resolveAnalyzeA = resolve;
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      }
      if (path === "/flags") return jsonResponse(makeFlagsPayload("proj_b", ["BETA_ONLY_FLAG"]));
      if (path === "/graph") return jsonResponse(makeGraphPayload());
      if (path === "/risks") return jsonResponse(makeRisksPayload());
      if (path === "/explanations") return jsonResponse(makeExplanationsPayload());
      if (path === "/results") {
        return jsonResponse({
          project_id: "proj_b",
          source_type: "uploaded",
          execution_allowed: false,
          static_analysis_status: "Completed",
          runtime_verification_status: "Not Executed",
          summary: null,
          results: [],
        });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    window.sessionStorage.setItem("flaglens.selectedProjectId", "proj_a");
    const { queryClient } = await renderRoutedApp("/");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Analyze Project" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Analyze Project" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Analyzing.../i })).toBeDisabled();
    });

    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "proj_b" } });
    await waitFor(() => {
      expect(screen.getByText("BETA_ONLY_FLAG")).toBeInTheDocument();
    });

    // Even if proj_a resolves late, it must not overwrite proj_b or populate proj_a cache stale state
    await act(async () => {
      resolveAnalyzeA?.(jsonResponse(makeAnalyzeResponse("proj_a", "Project Alpha")));
    });

    expect(queryClient.getQueryData(flaglensKeys.analysis("proj_a"))).toBeNull();
    expect(screen.getByText("BETA_ONLY_FLAG")).toBeInTheDocument();
  });

  it("supports keyboard navigation, Enter/Space activation, and visible focus on /results semantic row buttons", async () => {
    const sampleProject = makeProject(SAMPLE_PROJECT_ID, "Sample E-Commerce App", {
      source_type: "sample",
    });
    window.sessionStorage.setItem("flaglens.selectedProjectId", SAMPLE_PROJECT_ID);

    mockAuthenticatedUser((path) => {
      if (path === "/projects") return jsonResponse({ total: 1, projects: [sampleProject] });
      if (path === "/flags") return jsonResponse(makeFlagsPayload(SAMPLE_PROJECT_ID));
      if (path === "/graph") return jsonResponse(makeGraphPayload());
      if (path === "/risks") return jsonResponse(makeRisksPayload());
      if (path === "/explanations") return jsonResponse(makeExplanationsPayload());
      if (path === "/results") return jsonResponse(makeSampleResultsPayload());
      return jsonResponse({ detail: "Not found" }, 404);
    });

    await renderRoutedApp("/results");

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "test_new_payment_new_order_flow" }),
      ).toBeInTheDocument();
    });

    const btn1 = screen.getByRole("button", { name: "test_new_payment_new_order_flow" });
    const btn2 = screen.getByRole("button", { name: "test_baseline_new_payment" });
    const btn3 = screen.getByRole("button", { name: "test_baseline_discount_engine" });

    // Ensure semantic buttons with visible focus ring and no nested buttons/links inside the row
    expect(btn1.tagName).toBe("BUTTON");
    expect(btn1.className).toContain("focus-visible:ring-2");
    expect(btn1.closest("tr")?.querySelectorAll("button, a").length).toBe(1);
    expect(btn1.closest("tr")?.getAttribute("tabindex")).toBeNull();
    expect(btn1).toHaveAttribute("aria-pressed", "true");

    // ArrowDown moves focus and selection to row 2
    btn1.focus();
    fireEvent.keyDown(btn1, { key: "ArrowDown" });
    expect(document.activeElement).toBe(btn2);
    expect(screen.getByText(/Console output · test_baseline_new_payment/)).toBeInTheDocument();
    expect(btn2).toHaveAttribute("aria-pressed", "true");

    // ArrowUp moves focus and selection back to row 1
    fireEvent.keyDown(btn2, { key: "ArrowUp" });
    expect(document.activeElement).toBe(btn1);
    expect(
      screen.getByText(/Console output · test_new_payment_new_order_flow/),
    ).toBeInTheDocument();

    // Keyboard activation (click via Enter/Space on native button) on row 3 selects it
    btn3.focus();
    fireEvent.keyDown(btn3, { key: "Enter" });
    fireEvent.click(btn3);
    expect(screen.getByText(/Console output · test_baseline_discount_engine/)).toBeInTheDocument();

    btn2.focus();
    fireEvent.keyDown(btn2, { key: " " });
    fireEvent.click(btn2);
    expect(screen.getByText(/Console output · test_baseline_new_payment/)).toBeInTheDocument();
  });

  it("requires Delete confirmation showing project name, supports Cancel/Escape & project-switch reset, preserves state on failure, and blocks duplicate DELETEs", async () => {
    const projectA = makeProject("proj_del_1", "Alpha Payments App");
    const projectB = makeProject("proj_del_2", "Beta Search App");
    window.sessionStorage.setItem("flaglens.selectedProjectId", projectA.project_id);

    let deleteCalls = 0;
    let shouldFailDelete = true;
    let deletedA = false;
    let resolveDelayedDelete!: (resp: Response) => void;

    mockAuthenticatedUser((path, method) => {
      if (path === "/projects") {
        const remaining = deletedA ? [projectB] : [projectA, projectB];
        return jsonResponse({ total: remaining.length, projects: remaining });
      }
      if (path === "/flags") return jsonResponse(makeFlagsPayload(projectA.project_id));
      if (path === "/graph") return jsonResponse(makeGraphPayload());
      if (path === "/risks") return jsonResponse(makeRisksPayload());
      if (path === `/projects/${projectA.project_id}` && method === "DELETE") {
        deleteCalls += 1;
        if (shouldFailDelete) {
          return jsonResponse(
            { detail: "Cannot delete project while an analysis job is queued or running." },
            409,
          );
        }
        return new Promise<Response>((resolve) => {
          resolveDelayedDelete = resolve;
        });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ProjectProvider>
          <AsyncAnalysisJobProvider>
            <ProjectUploadPanel />
          </AsyncAnalysisJobProvider>
        </ProjectProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Alpha Payments App/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    });

    // 1. Clicking Delete does NOT call DELETE immediately; shows project name + Cancel/Confirm Delete
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteCalls).toBe(0);
    const confirmRegion = screen.getByRole("region", { name: "Confirm project deletion" });
    expect(within(confirmRegion).getByText("Alpha Payments App")).toBeInTheDocument();

    // 2. Cancel aborts deletion with zero DELETE calls
    fireEvent.click(within(confirmRegion).getByRole("button", { name: "Cancel" }));
    expect(deleteCalls).toBe(0);
    expect(
      screen.queryByRole("region", { name: "Confirm project deletion" }),
    ).not.toBeInTheDocument();

    // 3. Switching projects resets open confirmation
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByRole("region", { name: "Confirm project deletion" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Select active FlagLens project"), {
      target: { value: projectB.project_id },
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "Confirm project deletion" }),
      ).not.toBeInTheDocument();
    });

    // Switch back to Alpha and test Escape cancel
    fireEvent.change(screen.getByLabelText("Select active FlagLens project"), {
      target: { value: projectA.project_id },
    });
    await waitFor(() => {
      expect(screen.getByText(/Alpha Payments App/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.keyDown(screen.getByRole("region", { name: "Confirm project deletion" }), {
      key: "Escape",
    });
    expect(
      screen.queryByRole("region", { name: "Confirm project deletion" }),
    ).not.toBeInTheDocument();
    expect(deleteCalls).toBe(0);

    // 4. Confirming when DELETE fails shows alert and preserves selection + caches
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/HTTP 409/);
    });
    expect(deleteCalls).toBe(1);
    expect(window.sessionStorage.getItem("flaglens.selectedProjectId")).toBe(projectA.project_id);
    expect(queryClient.getQueryData(flaglensKeys.flags(projectA.project_id))).toBeTruthy();

    // 5. Confirming when DELETE succeeds sends at most 1 request under rapid double-click
    shouldFailDelete = false;
    const confirmBtn = screen.getByRole("button", { name: "Confirm Delete" });
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(deleteCalls).toBe(2);
    });
    expect(screen.getByRole("button", { name: "Deleting..." })).toBeDisabled();

    deletedA = true;
    await act(async () => {
      resolveDelayedDelete(jsonResponse({ status: "deleted", project_id: projectA.project_id }));
    });
    await waitFor(() => {
      expect(screen.getByText(/ID: None/)).toBeInTheDocument();
    });
    expect(deleteCalls).toBe(2);
  });
});
