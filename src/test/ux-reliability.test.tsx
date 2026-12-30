import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AsyncAnalysisJobProvider } from "@/components/flaglens/async-job-provider";
import { AsyncJobStatusPanel } from "@/components/flaglens/async-job-panel";
import { AuthGate, AuthProvider, useAuthContext } from "@/components/flaglens/auth-context";
import { ProjectProvider, useProjectContext } from "@/components/flaglens/project-context";
import { ProjectUploadPanel } from "@/components/flaglens/project-upload-panel";
import { flaglensKeys } from "@/hooks/use-flaglens";
import { ACTIVE_ASYNC_JOBS_STORAGE_KEY, useAsyncAnalysisJob } from "@/hooks/use-async-analysis-job";
import { getAuthToken, SAMPLE_PROJECT_ID, setAuthToken } from "@/lib/flaglens-api";
import type {
  AnalysisJobResponse,
  AnalysisJobStatus,
  FlagsResponse,
  GraphResponse,
  JobResultsResponse,
  ProjectSummary,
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
  sourceType: "sample" | "uploaded" = "uploaded",
  ownerId = "usr_alice",
): ProjectSummary {
  return {
    project_id: projectId,
    project_name: name,
    owner_id: ownerId,
    archive_filename: sourceType === "uploaded" ? `${projectId}.zip` : null,
    source_type: sourceType,
    execution_allowed: sourceType === "sample",
    upload_status: "accepted",
    uploaded_at: "2026-12-29T10:00:00Z",
    accepted_python_files: 2,
    accepted_files: ["app.py", "billing.py"],
    skipped_files: [],
    warnings: [],
    validation_errors: [],
    total_bytes: 1024,
    total_lines: 80,
    analysis_status: "completed",
    static_analysis_status: "Completed",
    runtime_verification_status: sourceType === "sample" ? "Executed" : "Not Executed",
    analyzed_at: "2026-12-29T10:01:00Z",
    analysis_error: null,
    evaluation: null,
  };
}

function makeJob(
  projectId: string,
  status: AnalysisJobStatus,
  overrides?: Partial<AnalysisJobResponse>,
): AnalysisJobResponse {
  return {
    job_id: `job_${projectId}_01`,
    project_id: projectId,
    status,
    stage: status,
    attempt: 1,
    created_at: "2026-12-29T10:00:00Z",
    updated_at: "2026-12-29T10:00:01Z",
    started_at: "2026-12-29T10:00:01Z",
    completed_at: null,
    error: null,
    deduplicated: false,
    status_url: `/jobs/job_${projectId}_01`,
    ...overrides,
  };
}

function makeResults(project: ProjectSummary): JobResultsResponse {
  return {
    status: "analyzed",
    job_id: `job_${project.project_id}_01`,
    project_id: project.project_id,
    project_name: project.project_name,
    source_type: project.source_type,
    source_dir: project.source_type === "sample" ? "sample_app" : project.project_id,
    static_analysis_status: "Completed",
    runtime_verification_status: project.source_type === "sample" ? "Executed" : "Not Executed",
    flags_discovered: 3,
    flags: ["FLAG_ONE", "FLAG_TWO", "FLAG_THREE"],
    graph: { nodes: 8, edges: 10, shared_variables: 1 },
    risks: {
      high: 1,
      medium: 1,
      low: 1,
      test_candidates: project.source_type === "sample" ? 2 : 0,
    },
    warnings: [],
    evaluation: null,
  };
}

function makeFlagsPayload(projectId: string): FlagsResponse {
  return {
    project_id: projectId,
    total: 2,
    flags: ["FLAG_ONE", "FLAG_TWO"],
    usages: [
      { flag_name: "FLAG_ONE", file_name: "app.py", function_name: "run", line_number: 10 },
      { flag_name: "FLAG_TWO", file_name: "app.py", function_name: "run", line_number: 14 },
    ],
    warnings: [],
    unsupported_patterns: [],
  };
}

function makeGraphPayload(): GraphResponse {
  return {
    nodes: [
      { id: "flag:FLAG_ONE", kind: "flag", label: "FLAG_ONE" },
      { id: "flag:FLAG_TWO", kind: "flag", label: "FLAG_TWO" },
      { id: "function:app.py:run", kind: "function", label: "run", file: "app.py" },
      { id: "file:app.py", kind: "file", label: "app.py", file: "app.py" },
    ],
    edges: [
      { source: "flag:FLAG_ONE", target: "function:app.py:run", relation: "checks" },
      { source: "flag:FLAG_TWO", target: "function:app.py:run", relation: "checks" },
    ],
    shared_variables: [{ name: "shared_state", functions: [{ name: "run", file: "app.py" }] }],
  };
}

function makeRisksPayload(): RisksResponse {
  return {
    schema_version: "1.0",
    generated_at: "2026-12-29T10:01:00Z",
    source_graph: "graph.json",
    total_flags: 2,
    total_pairs_analyzed: 1,
    summary: { high: 1, medium: 0, low: 0, test_candidates: 0 },
    risks: [
      {
        pair_id: "FLAG_ONE+FLAG_TWO",
        flags: ["FLAG_ONE", "FLAG_TWO"],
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
        affected_modules: ["app.py"],
        affected_functions: ["run"],
        shared_symbols: ["shared_state"],
        reachable_exceptions: [],
        evidence: [],
      },
    ],
    warnings: [],
    limitations: [],
  };
}

async function renderRoutedApp(initialPath = "/") {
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

function ProviderWorkbench() {
  const { user, logout } = useAuthContext();
  const { selectedProjectId, selectedProject, setSelectedProjectId } = useProjectContext();
  const asyncJob = useAsyncAnalysisJob();

  return (
    <div>
      <span data-testid="user">{user?.username}</span>
      <span data-testid="project">{selectedProjectId ?? "none"}</span>
      <button
        type="button"
        onClick={() => {
          if (selectedProjectId) {
            void asyncJob.startAsyncAnalysis(selectedProjectId);
          }
        }}
        disabled={!selectedProjectId || asyncJob.isActive}
      >
        Start Async
      </button>
      <button type="button" onClick={() => setSelectedProjectId("proj_b")}>
        Switch To B
      </button>
      <button type="button" onClick={() => setSelectedProjectId("proj_a")}>
        Switch To A
      </button>
      <button type="button" onClick={() => void logout()}>
        Log out
      </button>
      <AsyncJobStatusPanel
        controller={asyncJob}
        projectName={selectedProject?.project_name ?? selectedProjectId ?? "none"}
      />
    </div>
  );
}

describe("FlagLens UX reliability improvements", () => {
  afterEach(() => {
    setAuthToken(null);
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("keeps async job polling alive across / -> /risks -> / navigation without cancelling backend work", async () => {
    const project = makeProject("proj_nav", "Nav Continuity App", "uploaded");
    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

    let pollCalls = 0;
    const deleteJobCalls: string[] = [];
    const postAnalyzeCalls: string[] = [];
    const pollSignals: AbortSignal[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      const path = url.pathname;
      const method = init?.method ?? "GET";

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
      if (path === "/flags") return jsonResponse(makeFlagsPayload(project.project_id));
      if (path === "/graph") return jsonResponse(makeGraphPayload());
      if (path === "/risks") return jsonResponse(makeRisksPayload());
      if (path === "/results") {
        return jsonResponse({
          project_id: project.project_id,
          project_name: project.project_name,
          source_type: "uploaded",
          static_analysis_status: "Completed",
          runtime_verification_status: "Not Executed",
          execution_allowed: false,
          reason: "Static analysis only.",
          summary: null,
          results: [],
        });
      }
      if (path === "/jobs/analyze" && method === "POST") {
        postAnalyzeCalls.push(path);
        return jsonResponse(makeJob(project.project_id, "queued"), 202);
      }
      if (path.startsWith("/jobs/") && method === "DELETE") {
        deleteJobCalls.push(path);
        return jsonResponse({}, 404);
      }
      if (path === `/jobs/job_${project.project_id}_01/results`) {
        return jsonResponse(makeResults(project));
      }
      if (path === `/jobs/job_${project.project_id}_01`) {
        if (init?.signal) pollSignals.push(init.signal);
        pollCalls += 1;
        if (pollCalls === 1) {
          return jsonResponse(makeJob(project.project_id, "running", { attempt: 1 }));
        }
        return jsonResponse(makeJob(project.project_id, "succeeded", { attempt: 1 }));
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    const { router } = await renderRoutedApp("/");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Analyze Async" })).toBeEnabled();
    });

    // 1. Start async job on /
    fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));
    await waitFor(() => {
      expect(screen.getByText("Queued")).toBeInTheDocument();
      expect(screen.getByText(`job_${project.project_id}_01`)).toBeInTheDocument();
    });

    // 2. Navigate to /risks while queued/running — must NOT cancel or lose job
    await act(async () => {
      await router.navigate({ to: "/risks" });
    });
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Risk Intelligence" })).toBeInTheDocument();
      expect(screen.getByText(`job_${project.project_id}_01`)).toBeInTheDocument();
    });

    // 3. Polling continues cleanly while mounted on /risks
    await waitFor(
      () => {
        expect(pollCalls).toBeGreaterThanOrEqual(2);
        expect(screen.getByText("Succeeded")).toBeInTheDocument();
      },
      { timeout: 4500 },
    );

    // 4-6. Navigate back to / -> completed results remain accessible and no DELETE/duplicate POST occurred
    await act(async () => {
      await router.navigate({ to: "/" });
    });
    await waitFor(() => {
      expect(screen.getByText("Succeeded")).toBeInTheDocument();
      expect(screen.getByText(/3 flags discovered, 8 graph nodes, 10 edges/i)).toBeInTheDocument();
    });

    expect(deleteJobCalls).toHaveLength(0);
    expect(postAnalyzeCalls).toHaveLength(1);
    expect(pollSignals.every((sig) => !sig.aborted)).toBe(true);
  });

  it("supports explicit cancel, project switching isolation, logout cleanup, and reload recovery safely", async () => {
    const projectA = makeProject("proj_a", "Project Alpha", "uploaded", "usr_alice");
    const projectB = makeProject("proj_b", "Project Beta", "uploaded", "usr_alice");

    let alicePollCount = 0;
    const deleteJobCalls: string[] = [];

    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", projectA.project_id);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      const path = url.pathname;
      const pid = url.searchParams.get("project_id");
      const method = init?.method ?? "GET";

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
      if (path === "/auth/logout") {
        return jsonResponse({ status: "logged_out", user_id: "usr_alice" });
      }
      if (path === "/projects") {
        return jsonResponse({ total: 2, projects: [projectA, projectB] });
      }
      if (path.startsWith("/jobs/") && method === "DELETE") {
        deleteJobCalls.push(path);
        return jsonResponse({}, 404);
      }
      if (path === "/jobs/analyze") {
        return jsonResponse(makeJob(pid ?? "proj_a", "queued"), 202);
      }
      if (path === "/jobs/job_proj_a_01/results") {
        return jsonResponse(makeResults(projectA));
      }
      if (path === `/jobs/job_proj_a_01`) {
        alicePollCount += 1;
        return jsonResponse(makeJob("proj_a", alicePollCount >= 2 ? "succeeded" : "running"));
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const firstMount = render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthGate>
            <ProjectProvider>
              <AsyncAnalysisJobProvider pollIntervalMs={20} maxPollAttempts={20} timeoutMs={5000}>
                <ProviderWorkbench />
              </AsyncAnalysisJobProvider>
            </ProjectProvider>
          </AuthGate>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent("alice");
      expect(screen.getByTestId("project")).toHaveTextContent("proj_a");
    });

    // Start job on Project A -> persisted without token
    fireEvent.click(screen.getByRole("button", { name: "Start Async" }));
    await waitFor(() => {
      expect(screen.getByText("Queued")).toBeInTheDocument();
    });
    const persistedRaw = window.sessionStorage.getItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY) ?? "";
    expect(persistedRaw).toContain("job_proj_a_01");
    expect(persistedRaw).not.toContain("signed.token");

    // Project switching isolation: switch to B while A runs -> B shows idle, A continues safely
    fireEvent.click(screen.getByRole("button", { name: "Switch To B" }));
    expect(screen.getByTestId("project")).toHaveTextContent("proj_b");
    expect(screen.queryByText("job_proj_a_01")).not.toBeInTheDocument();

    // Switching back to A shows A's recovered/completed job without cancelling server work
    fireEvent.click(screen.getByRole("button", { name: "Switch To A" }));
    await waitFor(() => {
      expect(screen.getByText("Succeeded")).toBeInTheDocument();
    });
    expect(deleteJobCalls).toHaveLength(0);

    // Explicit Stop Tracking stops browser polling & clears recovery state
    alicePollCount = 0;
    fireEvent.click(screen.getByRole("button", { name: "Start Async" }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Stop tracking async job in browser" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Stop Tracking")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Stops tracking this job in your browser. Analysis may continue on the server.",
        ),
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Stop tracking async job in browser" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY)).toBeNull();

    // Reload recovery: start active job, unmount provider, remount cleanly -> recovers via GET /jobs/{id}
    alicePollCount = 0;
    fireEvent.click(screen.getByRole("button", { name: "Start Async" }));
    await waitFor(() => {
      expect(screen.getByText("Queued")).toBeInTheDocument();
    });
    firstMount.unmount();

    const freshClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={freshClient}>
        <AuthProvider>
          <AuthGate>
            <ProjectProvider>
              <AsyncAnalysisJobProvider pollIntervalMs={20} maxPollAttempts={20} timeoutMs={5000}>
                <ProviderWorkbench />
              </AsyncAnalysisJobProvider>
            </ProjectProvider>
          </AuthGate>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Succeeded")).toBeInTheDocument();
    });

    // Logout clears user-owned job state, storage, and stops polling
    alicePollCount = 0;
    fireEvent.click(screen.getByRole("button", { name: "Start Async" }));
    await waitFor(() => {
      expect(screen.getByText("Queued")).toBeInTheDocument();
    });
    const pollsBeforeLogout = fetchSpy.mock.calls.filter(([u]) =>
      String(u).includes("/jobs/job_proj_a_01"),
    ).length;

    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    });
    expect(getAuthToken()).toBeNull();
    expect(window.sessionStorage.getItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY)).toBeNull();

    await new Promise((resolve) => setTimeout(resolve, 60));
    const pollsAfterLogout = fetchSpy.mock.calls.filter(([u]) =>
      String(u).includes("/jobs/job_proj_a_01"),
    ).length;
    expect(pollsAfterLogout).toBe(pollsBeforeLogout);
  });

  it("Stop Tracking stops polling and clears browser recovery without cancelling server work or affecting other projects", async () => {
    const projectA = makeProject("proj_a", "Project Alpha", "uploaded", "usr_alice");
    const projectB = makeProject("proj_b", "Project Beta", "uploaded", "usr_alice");

    let pollsA = 0;
    const deleteJobCalls: string[] = [];

    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", projectB.project_id);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      const path = url.pathname;
      const pid = url.searchParams.get("project_id");
      const method = init?.method ?? "GET";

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
      if (path.startsWith("/jobs/") && method === "DELETE") {
        deleteJobCalls.push(path);
        return jsonResponse({}, 404);
      }
      if (path === "/jobs/analyze" && method === "POST") {
        return jsonResponse(makeJob(pid ?? "proj_a", "queued"), 202);
      }
      if (path === "/jobs/job_proj_a_01") {
        pollsA += 1;
        return jsonResponse(makeJob("proj_a", "running", { attempt: pollsA }));
      }
      if (path === "/jobs/job_proj_b_01") {
        return jsonResponse(makeJob("proj_b", "running", { attempt: 1 }));
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthGate>
            <ProjectProvider>
              <AsyncAnalysisJobProvider pollIntervalMs={20} maxPollAttempts={50} timeoutMs={5000}>
                <ProviderWorkbench />
              </AsyncAnalysisJobProvider>
            </ProjectProvider>
          </AuthGate>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("project")).toHaveTextContent("proj_b");
    });

    // Start tracking Project B
    fireEvent.click(screen.getByRole("button", { name: "Start Async" }));
    await waitFor(() => {
      expect(screen.getByText("job_proj_b_01")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Stops tracking this job in your browser. Analysis may continue on the server.",
        ),
      ).toBeInTheDocument();
    });

    // Switch to Project A and start tracking Project A
    fireEvent.click(screen.getByRole("button", { name: "Switch To A" }));
    await waitFor(() => {
      expect(screen.getByTestId("project")).toHaveTextContent("proj_a");
    });
    fireEvent.click(screen.getByRole("button", { name: "Start Async" }));
    await waitFor(() => {
      expect(screen.getByText("job_proj_a_01")).toBeInTheDocument();
      expect(screen.getByText("Stop Tracking")).toBeInTheDocument();
    });

    // Wait for at least 1 poll on Project A, then Stop Tracking on Project A
    await waitFor(() => {
      expect(pollsA).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getByRole("button", { name: "Stop tracking async job in browser" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    const pollsAAtStop = pollsA;

    // Wait past several poll intervals: Project A polling stays stopped, zero DELETE calls
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80));
    });
    expect(pollsA).toBe(pollsAAtStop);
    expect(deleteJobCalls).toHaveLength(0);

    // Reload recovery clears proj_a while keeping proj_b intact
    const persisted = JSON.parse(
      window.sessionStorage.getItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY) ?? "{}",
    ) as Record<string, unknown>;
    expect(persisted["proj_a"]).toBeUndefined();
    expect(persisted["proj_b"]).toBeTruthy();

    // Switching back to Project B confirms Project B tracking stayed isolated and alive
    fireEvent.click(screen.getByRole("button", { name: "Switch To B" }));
    await waitFor(() => {
      expect(screen.getByText("job_proj_b_01")).toBeInTheDocument();
      expect(screen.getByText("Stop Tracking")).toBeInTheDocument();
    });
  });

  it.each(["/flags", "/graph", "/risks", "/explain"] as const)(
    "exposes Analyze Async cleanly on %s with loading, duplicate prevention, and static-only safety",
    async (routePath) => {
      const project = makeProject("proj_sec_route", "Secondary Route Upload", "uploaded");
      setAuthToken("signed.token.alice");
      window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

      let resolvePost!: (resp: Response) => void;
      const deferredPost = new Promise<Response>((resolve) => {
        resolvePost = resolve;
      });
      let postCount = 0;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const path = new URL(String(input)).pathname;
        const method = init?.method ?? "GET";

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
        if (path === "/flags") return jsonResponse(makeFlagsPayload(project.project_id));
        if (path === "/graph") return jsonResponse(makeGraphPayload());
        if (path === "/risks") return jsonResponse(makeRisksPayload());
        if (path === "/explanations") {
          return jsonResponse({
            schema_version: "1.0",
            generated_at: "2026-12-29T10:01:00Z",
            total_explanations: 0,
            explanations: [],
          });
        }
        if (path === "/jobs/analyze" && method === "POST") {
          postCount += 1;
          return deferredPost;
        }
        if (path === `/jobs/job_${project.project_id}_01/results`) {
          return jsonResponse(makeResults(project));
        }
        return jsonResponse({ detail: "Not found" }, 404);
      });

      await renderRoutedApp(routePath);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Analyze Async" })).toBeEnabled();
      });

      const syncBtnLabel = routePath === "/graph" ? "Rebuild Graph" : "Analyze Project";
      const asyncBtn = screen.getByRole("button", { name: "Analyze Async" });

      // Rapid double click triggers only 1 POST and disables both buttons cleanly
      fireEvent.click(asyncBtn);
      fireEvent.click(screen.getByRole("button", { name: /Analyze Async|Running Job/i }));
      expect(postCount).toBe(1);

      expect(screen.getByRole("button", { name: "Running Job..." })).toBeDisabled();
      expect(screen.getByRole("button", { name: syncBtnLabel })).toBeDisabled();

      // Uploaded projects never expose runtime execution controls on secondary routes
      expect(
        screen.queryByRole("button", { name: /Generate Tests|Execute Tests/i }),
      ).not.toBeInTheDocument();

      await act(async () => {
        resolvePost(jsonResponse(makeJob(project.project_id, "succeeded"), 200));
      });

      await waitFor(() => {
        expect(screen.getByText("Succeeded")).toBeInTheDocument();
        expect(screen.getByText(/Runtime Verification: Not Executed\./)).toBeInTheDocument();
      });
    },
  );

  it.each([
    {
      status: 409,
      detail: "Cannot delete project while an analysis job is queued or running.",
      expected: /HTTP 409/,
    },
    { status: 403, detail: "You do not own this project.", expected: /HTTP 403/ },
    { status: 401, detail: "Session missing or expired.", expected: /HTTP 401/ },
    { status: 404, detail: "Project does not exist.", expected: /HTTP 404/ },
    { status: 0, detail: "Failed to fetch", expected: /Unable to delete project/ },
  ])(
    "displays accessible alert and preserves selection & caches when DELETE /projects fails ($status)",
    async ({ status, detail, expected }) => {
      const project = makeProject("proj_del_err", "Delete Fail App", "uploaded");
      window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const path = new URL(String(input)).pathname;
        const method = init?.method ?? "GET";
        if (path === "/projects") return jsonResponse({ total: 1, projects: [project] });
        if (path === "/flags") return jsonResponse(makeFlagsPayload(project.project_id));
        if (path === "/graph") return jsonResponse(makeGraphPayload());
        if (path === "/risks") return jsonResponse(makeRisksPayload());
        if (path === `/projects/${project.project_id}` && method === "DELETE") {
          if (status === 0) {
            throw new TypeError(detail);
          }
          return jsonResponse({ detail }, status);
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
        expect(screen.getByText(/2 flags/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      await waitFor(() => {
        expect(
          screen.getByRole("region", { name: "Confirm project deletion" }),
        ).toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));

      await waitFor(() => {
        const alert = screen.getByRole("alert");
        expect(alert).toHaveTextContent(expected);
      });

      // Selection and caches remain completely intact after failed deletion
      expect(window.sessionStorage.getItem("flaglens.selectedProjectId")).toBe(project.project_id);
      expect(queryClient.getQueryData(flaglensKeys.flags(project.project_id))).toBeTruthy();
      expect(queryClient.getQueryData(flaglensKeys.risks(project.project_id))).toBeTruthy();
    },
  );

  it("prevents duplicate DELETE /projects calls on rapid double click and clears state cleanly on success", async () => {
    const project = makeProject("proj_del_ok", "Delete Success App", "uploaded");
    window.sessionStorage.setItem("flaglens.selectedProjectId", project.project_id);

    let deleteCalls = 0;
    let resolveDelete!: (resp: Response) => void;
    const deferredDelete = new Promise<Response>((resolve) => {
      resolveDelete = resolve;
    });
    let deleted = false;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (path === "/projects") {
        return jsonResponse(
          deleted ? { total: 0, projects: [] } : { total: 1, projects: [project] },
        );
      }
      if (path === "/flags") return jsonResponse(makeFlagsPayload(project.project_id));
      if (path === "/graph") return jsonResponse(makeGraphPayload());
      if (path === "/risks") return jsonResponse(makeRisksPayload());
      if (path === `/projects/${project.project_id}` && method === "DELETE") {
        deleteCalls += 1;
        return deferredDelete;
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
      expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    });

    const deleteBtn = screen.getByRole("button", { name: "Delete" });
    fireEvent.click(deleteBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Confirm Delete" })).toBeInTheDocument();
    });
    const confirmDeleteBtn = screen.getByRole("button", { name: "Confirm Delete" });
    fireEvent.click(confirmDeleteBtn);
    fireEvent.click(confirmDeleteBtn);
    await waitFor(() => {
      expect(deleteCalls).toBe(1);
    });
    expect(deleteCalls).toBe(1);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Deleting..." })).toBeDisabled();
    });

    deleted = true;
    await act(async () => {
      resolveDelete(jsonResponse({ status: "deleted", project_id: project.project_id }));
    });

    await waitFor(() => {
      expect(screen.getByText(/ID: None/)).toBeInTheDocument();
    });
    expect(window.sessionStorage.getItem("flaglens.selectedProjectId")).toBeNull();
    expect(queryClient.getQueryData(flaglensKeys.flags(project.project_id))).toBeUndefined();
    expect(queryClient.getQueryData(flaglensKeys.risks(project.project_id))).toBeUndefined();
    expect(SAMPLE_PROJECT_ID).toBe("sample_app");
  });
});
