import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AsyncJobStatusPanel } from "@/components/flaglens/async-job-panel";
import { ProjectProvider, useProjectContext } from "@/components/flaglens/project-context";
import {
  useAsyncAnalysisJob,
  type UseAsyncAnalysisJobOptions,
} from "@/hooks/use-async-analysis-job";
import { useAnalyzeMutation } from "@/hooks/use-flaglens";
import { SAMPLE_PROJECT_ID } from "@/lib/flaglens-api";
import type {
  AnalysisJobResponse,
  AnalysisJobStatus,
  JobResultsResponse,
} from "@/lib/flaglens-types";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function isSyncAnalyzeUrl(input: unknown): boolean {
  const url = String(input);
  return url.endsWith("/analyze") && !url.includes("/jobs/analyze");
}

function makeJob(
  overrides: Partial<AnalysisJobResponse> & { status: AnalysisJobStatus },
): AnalysisJobResponse {
  return {
    job_id: "job_20261223_test0001",
    project_id: SAMPLE_PROJECT_ID,
    stage: overrides.status,
    attempt: 1,
    created_at: "2026-12-23T12:00:00Z",
    updated_at: "2026-12-23T12:00:01Z",
    started_at: "2026-12-23T12:00:01Z",
    completed_at: null,
    error: null,
    deduplicated: false,
    status_url: "/jobs/job_20261223_test0001",
    ...overrides,
  };
}

function makeJobResults(overrides?: Partial<JobResultsResponse>): JobResultsResponse {
  return {
    status: "analyzed",
    job_id: "job_20261223_test0001",
    project_id: SAMPLE_PROJECT_ID,
    project_name: "Sample E-Commerce App",
    source_type: "sample",
    source_dir: "sample_app",
    static_analysis_status: "Completed",
    runtime_verification_status: "Not Executed",
    flags_discovered: 4,
    flags: ["NEW_PAYMENT", "NEW_ORDER_FLOW", "DARK_MODE", "LEGACY_CHECKOUT"],
    graph: { nodes: 14, edges: 18, shared_variables: 2 },
    risks: { high: 1, medium: 2, low: 3, test_candidates: 3 },
    warnings: [],
    evaluation: null,
    ...overrides,
  };
}

function AsyncHarness({ options }: { options?: UseAsyncAnalysisJobOptions }) {
  const { selectedProjectId, setSelectedProjectId } = useProjectContext();
  const asyncJob = useAsyncAnalysisJob(options);
  const syncMutation = useAnalyzeMutation();

  return (
    <div>
      <span data-testid="active-project">{selectedProjectId ?? "none"}</span>
      <button
        type="button"
        onClick={() => {
          if (selectedProjectId) {
            void asyncJob.startAsyncAnalysis(selectedProjectId);
          }
        }}
        disabled={!selectedProjectId || asyncJob.isActive}
      >
        Analyze Async
      </button>
      <button
        type="button"
        onClick={() => {
          if (selectedProjectId) {
            syncMutation.mutate({ projectId: selectedProjectId });
          }
        }}
        disabled={!selectedProjectId || syncMutation.isPending}
      >
        Analyze Project
      </button>
      <button type="button" onClick={() => setSelectedProjectId("proj_other")}>
        Switch Project
      </button>
      {syncMutation.isSuccess ? (
        <div data-testid="sync-success">{syncMutation.data.flags_discovered}</div>
      ) : null}
      <AsyncJobStatusPanel
        controller={asyncJob}
        projectName={selectedProjectId ?? "none"}
        onRetry={() => {
          if (selectedProjectId) {
            void asyncJob.startAsyncAnalysis(selectedProjectId);
          }
        }}
      />
    </div>
  );
}

function renderHarness(options?: UseAsyncAnalysisJobOptions) {
  window.sessionStorage.setItem("flaglens.selectedProjectId", SAMPLE_PROJECT_ID);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <ProjectProvider>
        <AsyncHarness {...(options ? { options } : {})} />
      </ProjectProvider>
    </QueryClientProvider>,
  );
  return { ...utils, queryClient };
}

describe("Frontend async job integration", () => {
  afterEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("submits POST /jobs/analyze, polls Queued -> Running -> Succeeded, and displays transformed results", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/projects")) {
        return jsonResponse({
          total: 1,
          projects: [{ project_id: "sample_app", project_name: "Sample E-Commerce App" }],
        });
      }
      if (url.includes("/jobs/analyze")) {
        return jsonResponse(makeJob({ status: "queued", attempt: 0 }), 202);
      }
      if (url.endsWith("/results?project_id=sample_app")) {
        return jsonResponse(makeJobResults());
      }
      if (url.includes("/jobs/job_20261223_test0001")) {
        const pollCalls = fetchMock.mock.calls.filter(([u]) =>
          String(u).endsWith("/jobs/job_20261223_test0001?project_id=sample_app"),
        ).length;
        return jsonResponse(
          pollCalls === 1
            ? makeJob({ status: "running", attempt: 1 })
            : makeJob({ status: "succeeded", attempt: 1 }),
        );
      }
      return jsonResponse({ detail: "Unexpected URL" }, 404);
    });

    renderHarness({ pollIntervalMs: 10, maxPollAttempts: 10, timeoutMs: 5000 });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8000/projects", expect.anything());
    });

    fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));

    await waitFor(() => {
      expect(screen.getByText("Queued")).toBeInTheDocument();
      expect(screen.getByText("job_20261223_test0001")).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText("Running")).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText("Succeeded")).toBeInTheDocument();
    });

    expect(screen.getByText(/4 flags discovered, 14 graph nodes, 18 edges/i)).toBeInTheDocument();
    const syncCalls = fetchMock.mock.calls.filter(([u]) => isSyncAnalyzeUrl(u));
    expect(syncCalls).toHaveLength(0);
  });

  it("handles Failed and Expired job states without calling /results or falling back to /analyze", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/projects")) {
        return jsonResponse({
          total: 1,
          projects: [{ project_id: "sample_app", project_name: "Sample" }],
        });
      }
      if (url.includes("/jobs/analyze")) {
        const postCalls = fetchMock.mock.calls.filter(([u]) =>
          String(u).includes("/jobs/analyze"),
        ).length;
        return jsonResponse(
          makeJob({
            job_id: postCalls === 1 ? "job_20261223_fail0001" : "job_20261223_exp00002",
            status: "queued",
          }),
          202,
        );
      }
      if (url.includes("job_20261223_fail0001")) {
        return jsonResponse(
          makeJob({
            job_id: "job_20261223_fail0001",
            status: "failed",
            error: {
              code: "ANALYSIS_FAILED",
              message: "Worker analysis failed safely.",
              retryable: false,
            },
          }),
        );
      }
      if (url.includes("job_20261223_exp00002")) {
        return jsonResponse(
          makeJob({
            job_id: "job_20261223_exp00002",
            status: "expired",
          }),
        );
      }
      return jsonResponse({}, 404);
    });

    renderHarness({ pollIntervalMs: 10, maxPollAttempts: 5, timeoutMs: 5000 });

    fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));
    await waitFor(() => {
      expect(screen.getByText("Failed")).toBeInTheDocument();
      expect(screen.getByText("Worker analysis failed safely.")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry Async" }));
    await waitFor(() => {
      expect(screen.getByText("Expired")).toBeInTheDocument();
    });

    const resultsCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes("/results"));
    expect(resultsCalls).toHaveLength(0);
    const syncCalls = fetchMock.mock.calls.filter(([u]) => isSyncAnalyzeUrl(u));
    expect(syncCalls).toHaveLength(0);
  });

  it("stops polling at maxPollAttempts and shows clear timeout message", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/projects")) {
        return jsonResponse({
          total: 1,
          projects: [{ project_id: "sample_app", project_name: "Sample" }],
        });
      }
      if (url.includes("/jobs/analyze")) {
        return jsonResponse(makeJob({ status: "queued" }), 202);
      }
      if (url.includes("/jobs/job_20261223_test0001")) {
        return jsonResponse(makeJob({ status: "running" }));
      }
      return jsonResponse({}, 404);
    });

    renderHarness({ pollIntervalMs: 10, maxPollAttempts: 3, timeoutMs: 10_000 });
    fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));

    await waitFor(() => {
      expect(screen.getByText("Failed")).toBeInTheDocument();
      expect(screen.getByText(/Async analysis timed out/i)).toBeInTheDocument();
    });

    const pollCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("/jobs/job_20261223_test0001"),
    );
    expect(pollCalls).toHaveLength(3);
  });

  it("does not schedule overlapping polling intervals while a poll request is still in flight", async () => {
    let resolveFirstPoll!: (resp: Response) => void;
    const firstPollPromise = new Promise<Response>((resolve) => {
      resolveFirstPoll = resolve;
    });
    let pollCount = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/projects")) {
        return jsonResponse({
          total: 1,
          projects: [{ project_id: "sample_app", project_name: "Sample" }],
        });
      }
      if (url.includes("/jobs/analyze")) {
        return jsonResponse(makeJob({ status: "queued" }), 202);
      }
      if (url.endsWith("/results?project_id=sample_app")) {
        return jsonResponse(makeJobResults());
      }
      if (url.includes("/jobs/job_20261223_test0001")) {
        pollCount += 1;
        if (pollCount === 1) {
          return firstPollPromise;
        }
        return jsonResponse(makeJob({ status: "succeeded" }));
      }
      return jsonResponse({}, 404);
    });

    renderHarness({ pollIntervalMs: 10, maxPollAttempts: 10, timeoutMs: 5000 });
    fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));

    await waitFor(() => {
      expect(pollCount).toBe(1);
    });

    // Wait longer than pollIntervalMs while first poll is unresolved -> still only 1 poll!
    await new Promise((r) => setTimeout(r, 45));
    expect(pollCount).toBe(1);

    await act(async () => {
      resolveFirstPoll(jsonResponse(makeJob({ status: "running" })));
    });

    await waitFor(() => {
      expect(screen.getByText("Succeeded")).toBeInTheDocument();
    });
    expect(pollCount).toBe(2);
  });

  it("prevents duplicate POST submissions on rapid clicks and preserves sync workflow", async () => {
    let resolvePost!: (resp: Response) => void;
    const postPromise = new Promise<Response>((resolve) => {
      resolvePost = resolve;
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/projects")) {
        return jsonResponse({
          total: 1,
          projects: [{ project_id: "sample_app", project_name: "Sample" }],
        });
      }
      if (url.includes("/jobs/analyze")) {
        return postPromise;
      }
      if (url.endsWith("/results?project_id=sample_app")) {
        return jsonResponse(makeJobResults());
      }
      if (url.endsWith("/analyze")) {
        return jsonResponse({
          status: "analyzed",
          source_dir: "sample_app",
          flags_discovered: 4,
          flags: ["A", "B", "C", "D"],
          graph: { nodes: 10, edges: 12, shared_variables: 1 },
          risks: { high: 1, medium: 0, low: 5, test_candidates: 1 },
        });
      }
      return jsonResponse({}, 404);
    });

    renderHarness({ pollIntervalMs: 10, maxPollAttempts: 5, timeoutMs: 5000 });
    const asyncBtn = screen.getByRole("button", { name: "Analyze Async" });

    fireEvent.click(asyncBtn);
    fireEvent.click(asyncBtn);

    const postCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes("/jobs/analyze"));
    expect(postCalls).toHaveLength(1);

    await act(async () => {
      resolvePost(jsonResponse(makeJob({ status: "succeeded" }), 200));
    });

    await waitFor(() => {
      expect(screen.getByText("Succeeded")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Analyze Project" }));
    await waitFor(() => {
      expect(screen.getByTestId("sync-success")).toHaveTextContent("4");
    });
  });

  it("cancels in-flight request on unmount and avoids stale results when switching projects", async () => {
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = String(input);
      if (url.endsWith("/projects")) {
        return Promise.resolve(
          jsonResponse({
            total: 2,
            projects: [
              { project_id: "sample_app", project_name: "Sample" },
              { project_id: "proj_other", project_name: "Other" },
            ],
          }),
        );
      }
      if (url.includes("/jobs/analyze")) {
        capturedSignal = init?.signal ?? undefined;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("The operation was aborted.", "AbortError"));
          });
        });
      }
      return Promise.resolve(jsonResponse({}, 404));
    });

    const { unmount } = renderHarness({ pollIntervalMs: 10, maxPollAttempts: 5, timeoutMs: 5000 });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8000/projects", expect.anything());
    });

    fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));
    expect(capturedSignal?.aborted).toBe(false);

    // Switching project cancels active job & clears status panel immediately.
    fireEvent.click(screen.getByRole("button", { name: "Switch Project" }));
    expect(capturedSignal?.aborted).toBe(true);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    // Start again on proj_other then unmount -> aborts immediately.
    fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));
    const secondSignal = capturedSignal;
    expect(secondSignal?.aborted).toBe(false);
    unmount();
    expect(secondSignal?.aborted).toBe(true);
  });

  it.each([
    {
      name: "403 Forbidden on POST /jobs/analyze",
      endpoint: "post" as const,
      status: 403,
      detail: "Job management endpoints are restricted to local requests.",
      expectedText: /HTTP 403/i,
      expectedBadge: "Failed",
    },
    {
      name: "503 Queue Unavailable on POST /jobs/analyze",
      endpoint: "post" as const,
      status: 503,
      detail: "Analysis queue is currently unavailable.",
      expectedText: /HTTP 503/i,
      expectedBadge: "Failed",
    },
    {
      name: "404 Not Found on GET /jobs/{id}",
      endpoint: "poll" as const,
      status: 404,
      detail: "Job not found: job_20261223_test0001",
      expectedText: /HTTP 404/i,
      expectedBadge: "Failed",
    },
    {
      name: "409 Conflict on GET /jobs/{id}/results",
      endpoint: "results" as const,
      status: 409,
      detail: {
        message: "Job 'job_20261223_test0001' is currently 'running'; results are not available.",
        status: "running",
      },
      expectedText: /HTTP 409/i,
      expectedBadge: "Failed",
    },
    {
      name: "410 Gone on GET /jobs/{id}/results",
      endpoint: "results" as const,
      status: 410,
      detail: "Analysis job 'job_20261223_test0001' has expired.",
      expectedText: /HTTP 410/i,
      expectedBadge: "Expired",
    },
  ])(
    "handles $name cleanly without falling back to /analyze",
    async ({ endpoint, status, detail, expectedText, expectedBadge }) => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith("/projects")) {
          return jsonResponse({
            total: 1,
            projects: [{ project_id: "sample_app", project_name: "Sample" }],
          });
        }
        if (url.includes("/jobs/analyze")) {
          if (endpoint === "post") {
            return jsonResponse({ detail }, status);
          }
          return jsonResponse(
            makeJob({ status: endpoint === "results" ? "succeeded" : "queued" }),
            202,
          );
        }
        if (url.endsWith("/results?project_id=sample_app")) {
          if (endpoint === "results") {
            return jsonResponse({ detail }, status);
          }
          return jsonResponse(makeJobResults());
        }
        if (url.includes("/jobs/job_20261223_test0001")) {
          if (endpoint === "poll") {
            return jsonResponse({ detail }, status);
          }
          return jsonResponse(makeJob({ status: "succeeded" }));
        }
        return jsonResponse({}, 404);
      });

      renderHarness({ pollIntervalMs: 10, maxPollAttempts: 5, timeoutMs: 5000 });
      fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));

      await waitFor(() => {
        expect(screen.getByText(expectedBadge)).toBeInTheDocument();
        expect(screen.getByText(expectedText)).toBeInTheDocument();
      });

      const syncFallbacks = fetchMock.mock.calls.filter(([u]) => isSyncAnalyzeUrl(u));
      expect(syncFallbacks).toHaveLength(0);
    },
  );
});
