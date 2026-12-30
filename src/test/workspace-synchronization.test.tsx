import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useGenerateTestsMutation, useRunTestsMutation } from "@/hooks/use-flaglens";
import { ProjectProvider } from "@/components/flaglens/project-context";
import { SAMPLE_PROJECT_ID, setAuthToken } from "@/lib/flaglens-api";
import type {
  AnalyzeResponse,
  ExplanationsResponse,
  FlagsResponse,
  GraphResponse,
  ProjectSummary,
  RisksResponse,
  VerificationResultsResponse,
} from "@/lib/flaglens-types";
import { routeTree } from "@/routeTree.gen";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeProjectSummary(
  projectId: string,
  name: string,
  sourceType: "sample" | "uploaded" = "uploaded",
): ProjectSummary {
  return {
    project_id: projectId,
    project_name: name,
    owner_id: "usr_alice",
    archive_filename: sourceType === "uploaded" ? `${projectId}.zip` : null,
    source_type: sourceType,
    execution_allowed: sourceType === "sample",
    upload_status: "accepted",
    uploaded_at: "2026-12-27T10:00:00Z",
    accepted_python_files: sourceType === "sample" ? 5 : 2,
    accepted_files: ["app.py"],
    skipped_files: [],
    warnings: [],
    validation_errors: [],
    total_bytes: 1024,
    total_lines: 100,
    analysis_status: "completed",
    static_analysis_status: "Completed",
    runtime_verification_status: sourceType === "sample" ? "Executed" : "Not Executed",
    analyzed_at: "2026-12-27T10:01:00Z",
    analysis_error: null,
    evaluation: null,
  };
}

interface MockProjectFixtures {
  flags: FlagsResponse;
  graph: GraphResponse;
  risks: RisksResponse;
  explanations: ExplanationsResponse;
  analyze: AnalyzeResponse;
  results?: VerificationResultsResponse | undefined;
}

function makeFixtures(
  projectId: string,
  projectName: string,
  flagNames: [string, string],
  sourceType: "sample" | "uploaded" = "uploaded",
): MockProjectFixtures {
  const [f1, f2] = flagNames;
  const pairId = `${f1}+${f2}`;
  const fileName = `${projectId}_mod.py`;
  const fnName = `${projectId}_handler`;
  const symbolName = `${projectId}_shared_state`;

  return {
    flags: {
      project_id: projectId,
      total: 2,
      flags: [f1, f2],
      usages: [
        { flag_name: f1, file_name: fileName, function_name: fnName, line_number: 10 },
        { flag_name: f2, file_name: fileName, function_name: fnName, line_number: 14 },
      ],
      warnings: [],
      unsupported_patterns: [],
    },
    graph: {
      nodes: [
        { id: `flag:${f1}`, kind: "flag", label: f1 },
        { id: `flag:${f2}`, kind: "flag", label: f2 },
        { id: `function:${fileName}:${fnName}`, kind: "function", label: fnName, file: fileName },
        { id: `file:${fileName}`, kind: "file", label: fileName, file: fileName },
      ],
      edges: [
        { source: `flag:${f1}`, target: `function:${fileName}:${fnName}`, relation: "checks" },
        { source: `flag:${f2}`, target: `function:${fileName}:${fnName}`, relation: "checks" },
      ],
      shared_variables: [{ name: symbolName, functions: [{ name: fnName, file: fileName }] }],
    },
    risks: {
      schema_version: "1.0",
      generated_at: "2026-12-27T10:01:00Z",
      source_graph: "graph.json",
      total_flags: 2,
      total_pairs_analyzed: 1,
      summary: { high: 1, medium: 0, low: 0, test_candidates: 1 },
      risks: [
        {
          pair_id: pairId,
          flags: [f1, f2],
          risk_score: 85,
          risk_level: "HIGH",
          should_generate_tests: sourceType === "sample",
          priority: 1,
          score_breakdown: {
            shared_function: 30,
            shared_state: 30,
            conditional_path: 15,
            exception_path: 10,
          },
          affected_modules: [fileName],
          affected_functions: [fnName],
          shared_symbols: [symbolName],
          reachable_exceptions: [`${projectId}ConflictError`],
          evidence: [
            {
              evidence_id: `ev_${projectId}_1`,
              signal_type: "SHARED_STATE",
              severity: "HIGH",
              points: 30,
              file_path: fileName,
              function_name: fnName,
              line_number: 14,
              symbol: symbolName,
              involved_flags: [f1, f2],
              graph_path: [`flag:${f1}`, `function:${fileName}:${fnName}`, `flag:${f2}`],
              summary: `${f1} and ${f2} mutate ${symbolName} inside ${fnName}.`,
              details: {},
            },
          ],
        },
      ],
      warnings: [],
      limitations: [],
    },
    explanations: {
      schema_version: "1.0",
      generated_at: "2026-12-27T10:01:00Z",
      source_risks: "risks.json",
      source_results: sourceType === "sample" ? "test_results.json" : null,
      total_explanations: 1,
      explanations: [
        {
          pair_id: pairId,
          flags: [f1, f2],
          risk_level: "HIGH",
          risk_score: 85,
          verification_status: sourceType === "sample" ? "CONFIRMED_FAILURE" : "NOT_EXECUTED",
          test_status: sourceType === "sample" ? "FAIL" : null,
          shared_symbols: [symbolName],
          affected_modules: [fileName],
          affected_functions: [fnName],
          evidence_highlights: [`Highlight for ${projectId}: ${symbolName}`],
          explanation: `Static explanation strictly scoped to ${projectName} (${projectId}).`,
          exception: null,
        },
      ],
    },
    analyze: {
      status: "analyzed",
      project_id: projectId,
      project_name: projectName,
      source_type: sourceType,
      source_dir: projectId,
      static_analysis_status: "Completed",
      runtime_verification_status: "Not Executed",
      flags_discovered: 2,
      flags: [f1, f2],
      graph: { nodes: 4, edges: 2, shared_variables: 1 },
      risks: { high: 1, medium: 0, low: 0, test_candidates: 1 },
    },
    ...(sourceType === "sample"
      ? {
          results: {
            schema_version: "1.0",
            executed_at: "2026-12-27T10:02:00Z",
            summary: {
              total: 2,
              passed: 1,
              failed: 1,
              confirmed_failures: 1,
            },
            results: [
              {
                kind: "interaction",
                pair: [f1, f2],
                flags: [f1, f2],
                test_name: "test_sample_interaction",
                test_file: "generated_tests/test_sample_interaction.py",
                entry_point: fnName,
                status: "FAIL",
                pytest_status: "PASSED",
                verification_status: "CONFIRMED_FAILURE",
                duration: 0.01,
                exception_type: "RuntimeError",
                exception_message: "Sample failure confirmed",
                traceback: null,
              },
            ],
          },
        }
      : {}),
  };
}

function resolveProjectIdFromUrl(urlStr: string): string {
  const parsed = new URL(urlStr);
  return parsed.searchParams.get("project_id") ?? SAMPLE_PROJECT_ID;
}

async function renderRoutedApp(initialPath = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const history = createMemoryHistory({ initialEntries: [initialPath] });
  const router = createRouter({
    routeTree,
    history,
    context: { queryClient },
  });
  const view = render(<RouterProvider router={router} />);
  await waitFor(() => {
    expect(router.state.status).toBe("idle");
  });
  return { ...view, queryClient, router };
}

function buildStandardFetchMock(
  projectsList: ProjectSummary[],
  fixturesById: Record<string, MockProjectFixtures>,
  options?: {
    onBeforeResponse?: (url: string, projectId: string, init?: RequestInit) => Promise<void> | void;
  },
) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    const parsed = new URL(url);
    const path = parsed.pathname;

    if (path === "/health") {
      return jsonResponse({ status: "ok" });
    }
    if (path === "/auth/config") {
      return jsonResponse({
        auth_required: true,
        auth_ready: true,
        registration_enabled: true,
        session_ttl_seconds: 3600,
      });
    }
    if (path === "/auth/login") {
      return jsonResponse({
        access_token: "signed.token.alice",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: "2099-01-01T00:00:00+00:00",
        user: { user_id: "usr_alice", username: "alice" },
      });
    }
    if (path === "/auth/me") {
      return jsonResponse({
        user: { user_id: "usr_alice", username: "alice" },
        session: { sid: "sid_1", expires_at: "2099-01-01T00:00:00+00:00" },
      });
    }
    if (path === "/auth/logout") {
      return jsonResponse({ status: "logged_out", user_id: "usr_alice" });
    }
    if (path === "/projects") {
      return jsonResponse({ total: projectsList.length, projects: projectsList });
    }
    if (path.startsWith("/projects/") && init?.method === "DELETE") {
      const pid = decodeURIComponent(path.slice("/projects/".length));
      const idx = projectsList.findIndex((p) => p.project_id === pid);
      if (idx >= 0) {
        projectsList.splice(idx, 1);
      }
      return jsonResponse({ status: "deleted", project_id: pid });
    }

    const projectId = resolveProjectIdFromUrl(url);
    if (options?.onBeforeResponse) {
      await options.onBeforeResponse(url, projectId, init);
    }

    const fix = fixturesById[projectId];
    if (!fix) {
      return jsonResponse({ detail: `Unknown project ${projectId}` }, 404);
    }

    if (path === "/flags") return jsonResponse(fix.flags);
    if (path === "/graph") return jsonResponse(fix.graph);
    if (path === "/risks") return jsonResponse(fix.risks);
    if (path === "/explanations") return jsonResponse(fix.explanations);
    if (path === "/results") {
      if (fix.results) return jsonResponse(fix.results);
      return jsonResponse(
        {
          project_id: projectId,
          static_analysis_status: "Completed",
          runtime_verification_status: "Not Executed",
          reason: "Uploaded Python code is never executed.",
        },
        200,
      );
    }
    if (path === "/analyze" && init?.method === "POST") {
      return jsonResponse(fix.analyze);
    }

    return jsonResponse({ detail: "Not found" }, 404);
  });
}

describe("FlagLens clean workspace & project synchronization", () => {
  afterEach(() => {
    setAuthToken(null);
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("starts with an empty workspace, zero metrics, and never auto-loads sample_app on initial login", async () => {
    const projectsList = [
      makeProjectSummary(SAMPLE_PROJECT_ID, "Sample E-Commerce App", "sample"),
      makeProjectSummary("proj_a", "Project Alpha", "uploaded"),
    ];
    const fixtures = {
      [SAMPLE_PROJECT_ID]: makeFixtures(
        SAMPLE_PROJECT_ID,
        "Sample E-Commerce App",
        ["SAMPLE_FLAG_1", "SAMPLE_FLAG_2"],
        "sample",
      ),
      proj_a: makeFixtures("proj_a", "Project Alpha", ["ALPHA_ONE", "ALPHA_TWO"]),
    };

    const fetchMock = buildStandardFetchMock(projectsList, fixtures);
    await renderRoutedApp("/");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("e.g. dev.user"), { target: { value: "alice" } });
    fireEvent.change(screen.getByPlaceholderText("Enter password"), {
      target: { value: "StrongPassword123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "No project selected" })).toBeInTheDocument();
      expect(screen.getByText("No active workspace")).toBeInTheDocument();
    });

    // Zero metrics must be shown cleanly without sample_app numbers
    expect(screen.getAllByText("0")).toHaveLength(5);
    expect(screen.getByRole("button", { name: "Analyze Project" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Analyze Async" })).toBeDisabled();

    // Never auto-fetches /flags, /graph, /risks, /results, or /explanations before project selection
    const analysisPaths = fetchMock.mock.calls
      .map(([u]) => new URL(String(u)).pathname)
      .filter((p) => ["/flags", "/graph", "/risks", "/results", "/explanations"].includes(p));
    expect(analysisPaths).toHaveLength(0);
  });

  it("loads sample_app only when explicitly selected as a demonstration", async () => {
    setAuthToken("valid.token");
    const projectsList = [makeProjectSummary(SAMPLE_PROJECT_ID, "Sample E-Commerce App", "sample")];
    const fixtures = {
      [SAMPLE_PROJECT_ID]: makeFixtures(
        SAMPLE_PROJECT_ID,
        "Sample E-Commerce App",
        ["SAMPLE_FLAG_1", "SAMPLE_FLAG_2"],
        "sample",
      ),
    };

    buildStandardFetchMock(projectsList, fixtures);
    await renderRoutedApp("/");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "No project selected" })).toBeInTheDocument();
    });

    const loadButtons = screen.getAllByRole("button", { name: "Load Sample Demo" });
    fireEvent.click(loadButtons[0]!);

    await waitFor(() => {
      expect(screen.getByText("SAMPLE_FLAG_1")).toBeInTheDocument();
      expect(screen.getByText("SAMPLE_FLAG_2")).toBeInTheDocument();
    });
    expect(screen.getByText("Trusted Bundled Demo")).toBeInTheDocument();
  });

  it("synchronizes Flags, Graph, Risks, Explanations, and clears stale Project A state when switching to Project B", async () => {
    setAuthToken("valid.token");
    const projectsList = [
      makeProjectSummary(SAMPLE_PROJECT_ID, "Sample E-Commerce App", "sample"),
      makeProjectSummary("proj_a", "Project Alpha", "uploaded"),
      makeProjectSummary("proj_b", "Project Beta", "uploaded"),
    ];
    const fixtures = {
      [SAMPLE_PROJECT_ID]: makeFixtures(
        SAMPLE_PROJECT_ID,
        "Sample E-Commerce App",
        ["SAMPLE_1", "SAMPLE_2"],
        "sample",
      ),
      proj_a: makeFixtures("proj_a", "Project Alpha", ["ALPHA_FLAG_X", "ALPHA_FLAG_Y"]),
      proj_b: makeFixtures("proj_b", "Project Beta", ["BETA_FLAG_M", "BETA_FLAG_N"]),
    };

    buildStandardFetchMock(projectsList, fixtures);
    const { router } = await renderRoutedApp("/");

    await waitFor(() => {
      expect(screen.getByLabelText("Active workspace")).toBeInTheDocument();
    });

    // Select Project A and run Analyze Project (creating mutation success banner)
    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "proj_a" } });
    await waitFor(() => {
      expect(screen.getByText("ALPHA_FLAG_X")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Analyze Project" }));
    await waitFor(() => {
      expect(screen.getByText(/2 flags discovered, 4 graph nodes, 2 edges/i)).toBeInTheDocument();
    });

    // Switch to Project B -> Project A flags & previous analyze banner must disappear immediately
    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "proj_b" } });
    await waitFor(() => {
      expect(screen.getByText("BETA_FLAG_M")).toBeInTheDocument();
    });
    expect(screen.queryByText("ALPHA_FLAG_X")).not.toBeInTheDocument();
    expect(screen.queryByText(/2 flags discovered, 4 graph nodes/i)).not.toBeInTheDocument();

    // Verify all detail routes reflect Project B and never leak Project A
    for (const [path, expectedText, forbiddenText] of [
      ["/flags", "BETA_FLAG_M", "ALPHA_FLAG_X"],
      ["/graph", "proj_b_shared_state", "proj_a_shared_state"],
      ["/risks", "BETA_FLAG_M + BETA_FLAG_N", "ALPHA_FLAG_X + ALPHA_FLAG_Y"],
      ["/explain", "strictly scoped to Project Beta (proj_b)", "Project Alpha (proj_a)"],
      ["/results", "Runtime Verification: Not Executed", "test_sample_interaction"],
    ] as const) {
      await act(async () => {
        await router.navigate({ to: path });
      });
      await waitFor(() => {
        expect(
          screen.getAllByText(new RegExp(expectedText.replace(/[()+]/g, "\\$&"))).length,
        ).toBeGreaterThan(0);
      });
      expect(
        screen.queryByText(new RegExp(forbiddenText.replace(/[()+]/g, "\\$&"))),
      ).not.toBeInTheDocument();
    }
  });

  it("cancels outdated requests on rapid Project A -> B -> C switching and shows only Project C", async () => {
    setAuthToken("valid.token");
    const projectsList = [
      makeProjectSummary("proj_a", "Project Alpha", "uploaded"),
      makeProjectSummary("proj_b", "Project Beta", "uploaded"),
      makeProjectSummary("proj_c", "Project Gamma", "uploaded"),
    ];
    const fixtures = {
      proj_a: makeFixtures("proj_a", "Project Alpha", ["ALPHA_ONLY", "ALPHA_TWO"]),
      proj_b: makeFixtures("proj_b", "Project Beta", ["BETA_ONLY", "BETA_TWO"]),
      proj_c: makeFixtures("proj_c", "Project Gamma", ["GAMMA_ONLY", "GAMMA_TWO"]),
    };

    const abortedFlagsProjects: string[] = [];
    buildStandardFetchMock(projectsList, fixtures, {
      onBeforeResponse: async (url, projectId, init) => {
        if (
          new URL(url).pathname === "/flags" &&
          (projectId === "proj_a" || projectId === "proj_b")
        ) {
          await new Promise<void>((resolve, reject) => {
            const onAbort = () => {
              abortedFlagsProjects.push(projectId);
              reject(new DOMException("Aborted", "AbortError"));
            };
            if (init?.signal?.aborted) {
              onAbort();
              return;
            }
            init?.signal?.addEventListener("abort", onAbort, { once: true });
            setTimeout(resolve, 250);
          });
        }
      },
    });

    await renderRoutedApp("/flags");

    await waitFor(() => {
      expect(screen.getByLabelText("Active workspace")).toBeInTheDocument();
    });

    const select = screen.getByLabelText("Active workspace");
    fireEvent.change(select, { target: { value: "proj_a" } });
    fireEvent.change(select, { target: { value: "proj_b" } });
    fireEvent.change(select, { target: { value: "proj_c" } });

    await waitFor(() => {
      expect(screen.getByText("GAMMA_ONLY")).toBeInTheDocument();
    });
    expect(screen.queryByText("ALPHA_ONLY")).not.toBeInTheDocument();
    expect(screen.queryByText("BETA_ONLY")).not.toBeInTheDocument();
    expect(abortedFlagsProjects).toContain("proj_a");
    expect(abortedFlagsProjects).toContain("proj_b");
  });

  it("ignores late Project A API responses (even when fetch ignores AbortSignal) after switching to Project B", async () => {
    setAuthToken("valid.token");
    const projectsList = [
      makeProjectSummary("proj_a", "Project Alpha", "uploaded"),
      makeProjectSummary("proj_b", "Project Beta", "uploaded"),
    ];
    const fixtures = {
      proj_a: makeFixtures("proj_a", "Project Alpha", ["LATE_ALPHA_FLAG", "ALPHA_2"]),
      proj_b: makeFixtures("proj_b", "Project Beta", ["CURRENT_BETA_FLAG", "BETA_2"]),
    };

    let releaseLateAnalyze!: () => void;
    let releaseLateFlags!: () => void;

    buildStandardFetchMock(projectsList, fixtures, {
      onBeforeResponse: async (url, projectId) => {
        const pathname = new URL(url).pathname;
        if (projectId === "proj_a" && pathname === "/flags") {
          await new Promise<void>((resolve) => {
            releaseLateFlags = resolve;
          });
        }
        if (projectId === "proj_a" && pathname === "/analyze") {
          await new Promise<void>((resolve) => {
            releaseLateAnalyze = resolve;
          });
        }
      },
    });

    await renderRoutedApp("/");

    await waitFor(() => {
      expect(screen.getByLabelText("Active workspace")).toBeInTheDocument();
    });

    // Start slow GET + slow POST /analyze on Project A
    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "proj_a" } });
    fireEvent.click(screen.getByRole("button", { name: "Analyze Project" }));

    // Switch immediately to Project B before Project A resolves
    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "proj_b" } });
    await waitFor(() => {
      expect(screen.getByText("CURRENT_BETA_FLAG")).toBeInTheDocument();
    });

    // Resolve Project A's slow GET /flags and POST /analyze AFTER switching to Project B
    await act(async () => {
      releaseLateFlags?.();
      releaseLateAnalyze?.();
      await Promise.resolve();
    });

    // Project B must remain cleanly intact without stale banners or Project A flags
    expect(screen.getByText("CURRENT_BETA_FLAG")).toBeInTheDocument();
    expect(screen.queryByText("LATE_ALPHA_FLAG")).not.toBeInTheDocument();
    expect(screen.queryByText(/2 flags discovered, 4 graph nodes/i)).not.toBeInTheDocument();
  });

  it("resets workspace to empty state (not sample_app) and clears caches on project deletion", async () => {
    setAuthToken("valid.token");
    const projectsList = [
      makeProjectSummary(SAMPLE_PROJECT_ID, "Sample E-Commerce App", "sample"),
      makeProjectSummary("proj_a", "Project Alpha", "uploaded"),
    ];
    const fixtures = {
      [SAMPLE_PROJECT_ID]: makeFixtures(
        SAMPLE_PROJECT_ID,
        "Sample E-Commerce App",
        ["SAMPLE_1", "SAMPLE_2"],
        "sample",
      ),
      proj_a: makeFixtures("proj_a", "Project Alpha", ["ALPHA_DEL_FLAG", "ALPHA_2"]),
    };

    buildStandardFetchMock(projectsList, fixtures);
    const { queryClient } = await renderRoutedApp("/");

    await waitFor(() => {
      expect(screen.getByLabelText("Active workspace")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "proj_a" } });
    await waitFor(() => {
      expect(screen.getByText("ALPHA_DEL_FLAG")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Confirm Delete" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "No project selected" })).toBeInTheDocument();
    });
    expect(screen.queryByText("ALPHA_DEL_FLAG")).not.toBeInTheDocument();
    expect(screen.queryByText("SAMPLE_1")).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("flaglens.selectedProjectId")).toBeNull();
    expect(queryClient.getQueryCache().findAll({ queryKey: ["flaglens", "proj_a"] })).toHaveLength(
      0,
    );
  });

  it("clears selected workspace, storage, and caches on logout and starts empty on next login", async () => {
    setAuthToken("valid.token");
    const projectsList = [
      makeProjectSummary(SAMPLE_PROJECT_ID, "Sample E-Commerce App", "sample"),
      makeProjectSummary("proj_a", "Project Alpha", "uploaded"),
    ];
    const fixtures = {
      [SAMPLE_PROJECT_ID]: makeFixtures(
        SAMPLE_PROJECT_ID,
        "Sample E-Commerce App",
        ["SAMPLE_1", "SAMPLE_2"],
        "sample",
      ),
      proj_a: makeFixtures("proj_a", "Project Alpha", ["LOGOUT_ALPHA_FLAG", "ALPHA_2"]),
    };

    buildStandardFetchMock(projectsList, fixtures);
    const { queryClient } = await renderRoutedApp("/");

    await waitFor(() => {
      expect(screen.getByLabelText("Active workspace")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "proj_a" } });
    await waitFor(() => {
      expect(screen.getByText("LOGOUT_ALPHA_FLAG")).toBeInTheDocument();
    });
    expect(window.sessionStorage.getItem("flaglens.selectedProjectId")).toBe("proj_a");

    fireEvent.click(screen.getAllByRole("button", { name: "Sign out" })[0]!);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    });
    expect(window.sessionStorage.getItem("flaglens.selectedProjectId")).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);

    // Log back in -> must start with clean empty workspace
    fireEvent.change(screen.getByPlaceholderText("e.g. dev.user"), { target: { value: "alice" } });
    fireEvent.change(screen.getByPlaceholderText("Enter password"), {
      target: { value: "StrongPassword123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "No project selected" })).toBeInTheDocument();
    });
    expect(screen.queryByText("LOGOUT_ALPHA_FLAG")).not.toBeInTheDocument();
  });

  it("enforces static-only controls for uploaded projects across routes and mutations", async () => {
    setAuthToken("valid.token");
    const projectsList = [
      makeProjectSummary(SAMPLE_PROJECT_ID, "Sample E-Commerce App", "sample"),
      makeProjectSummary("proj_a", "Project Alpha", "uploaded"),
    ];
    const fixtures = {
      [SAMPLE_PROJECT_ID]: makeFixtures(
        SAMPLE_PROJECT_ID,
        "Sample E-Commerce App",
        ["SAMPLE_1", "SAMPLE_2"],
        "sample",
      ),
      proj_a: makeFixtures("proj_a", "Project Alpha", ["UPLOADED_FLAG_1", "UPLOADED_FLAG_2"]),
    };

    const fetchMock = buildStandardFetchMock(projectsList, fixtures);
    const { router } = await renderRoutedApp("/tests");

    await waitFor(() => {
      expect(screen.getByLabelText("Active workspace")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "proj_a" } });

    await waitFor(() => {
      expect(
        screen.getByText("Runtime Testing Unavailable in Static-Analysis Mode"),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Generate Tests/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Execute Tests/i })).not.toBeInTheDocument();

    await act(async () => {
      await router.navigate({ to: "/pipeline" });
    });
    await waitFor(() => {
      expect(screen.getByText("Runtime execution disabled for uploads")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Generate Tests" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Execute Tests" })).not.toBeInTheDocument();

    // Direct hook safety check for uploaded projects
    window.sessionStorage.setItem("flaglens.selectedProjectId", "proj_a");
    function GuardProbe() {
      const gen = useGenerateTestsMutation();
      const run = useRunTestsMutation();
      return (
        <div>
          <button type="button" onClick={() => gen.mutate()}>
            Force Gen
          </button>
          <button type="button" onClick={() => run.mutate()}>
            Force Run
          </button>
          {gen.isError ? <span data-testid="gen-err">{gen.error.message}</span> : null}
          {run.isError ? <span data-testid="run-err">{run.error.message}</span> : null}
        </div>
      );
    }

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <ProjectProvider>
          <GuardProbe />
        </ProjectProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Force Gen" }));
    fireEvent.click(screen.getByRole("button", { name: "Force Run" }));

    await waitFor(() => {
      expect(screen.getByTestId("gen-err")).toHaveTextContent(
        /restricted to the trusted bundled sample application/i,
      );
      expect(screen.getByTestId("run-err")).toHaveTextContent(
        /restricted to the trusted bundled sample application/i,
      );
    });

    const forbiddenCalls = fetchMock.mock.calls.filter(([u]) => {
      const p = new URL(String(u)).pathname;
      return p === "/generate-tests" || p === "/run-tests";
    });
    expect(forbiddenCalls).toHaveLength(0);
  });

  it("renders dispatches_async Celery edges visually and filters via Async Dispatch button", async () => {
    setAuthToken("valid.token");
    const projectsList = [makeProjectSummary("proj_async", "Async Celery App", "uploaded")];
    const baseFix = makeFixtures("proj_async", "Async Celery App", ["UI_SWITCH", "BG_FLAG"]);
    baseFix.graph = {
      nodes: [
        { id: "flag:UI_SWITCH", kind: "flag", label: "UI_SWITCH" },
        { id: "flag:BG_FLAG", kind: "flag", label: "BG_FLAG" },
        { id: "function:app.py:view_fn", kind: "function", label: "view_fn", file: "app.py" },
        { id: "function:app.py:bg_task", kind: "function", label: "bg_task", file: "app.py" },
      ],
      edges: [
        { source: "flag:UI_SWITCH", target: "function:app.py:view_fn", relation: "checks" },
        { source: "flag:BG_FLAG", target: "function:app.py:bg_task", relation: "checks" },
        {
          source: "function:app.py:view_fn",
          target: "function:app.py:bg_task",
          relation: "dispatches_async",
        },
      ],
      shared_variables: [],
    };
    const fixtures = { proj_async: baseFix };

    buildStandardFetchMock(projectsList, fixtures);
    await renderRoutedApp("/graph");

    await waitFor(() => {
      expect(screen.getByLabelText("Active workspace")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Active workspace"), {
      target: { value: "proj_async" },
    });

    await waitFor(() => {
      expect(screen.getByText("Asynchronous Celery Dispatches")).toBeInTheDocument();
    });
    expect(screen.getByTestId("async-dispatch-edge")).toBeInTheDocument();
    expect(
      screen.getByText(/execution order and cross-process timing are not guaranteed/i),
    ).toBeInTheDocument();

    const asyncFilterBtn = screen.getByRole("button", { name: "Async Dispatch" });
    fireEvent.click(asyncFilterBtn);

    expect(screen.getByText("1 of 3 edges")).toBeInTheDocument();
    expect(screen.getByText("Async Dispatch (dispatches_async)")).toBeInTheDocument();
  });
});
