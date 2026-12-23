import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  flaglensApi,
  formatAsyncJobErrorMessage,
  getApiBaseUrl,
  getErrorMessage,
  isNotFoundError,
  transformJobResultsToAnalyzeResponse,
} from "@/lib/flaglens-api";

describe("FlagLens API client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses environment backend URL configuration", () => {
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:8000");
  });

  it("fetches /health, /projects, and project-scoped /flags from the configured backend", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            total: 1,
            projects: [{ project_id: "sample_app", project_name: "Sample" }],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            total: 3,
            flags: ["ENABLE_WATERMARK", "OCR_FAST_PATH", "REDACT_PII"],
            usages: [
              {
                flag_name: "ENABLE_WATERMARK",
                file_name: "exporter.py",
                function_name: "export_pdf",
                line_number: 18,
              },
            ],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

    const health = await flaglensApi.getHealth();
    const projects = await flaglensApi.listProjects();
    const flags = await flaglensApi.getFlags("proj_doc_1");

    expect(health.status).toBe("ok");
    expect(projects.total).toBe(1);
    expect(flags.total).toBe(3);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/health",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8000/projects",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "http://127.0.0.1:8000/flags?project_id=proj_doc_1",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
  });

  it("uploads a ZIP project via multipart FormData and handles validation errors", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            project_id: "proj_123",
            project_name: "doc_processor",
            upload_status: "accepted",
            accepted_python_files: 4,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            detail: {
              message: "Path traversal ('..') is not allowed in archives.",
              validation_errors: ["Path traversal ('..') is not allowed in archives."],
            },
          }),
          {
            status: 400,
            statusText: "Bad Request",
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

    const file = new File(["fakezip"], "doc_processor.zip", { type: "application/zip" });
    const uploaded = await flaglensApi.uploadProject(file, "doc_processor");
    expect(uploaded.project_id).toBe("proj_123");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/projects/upload",
      expect.objectContaining({
        method: "POST",
        body: expect.any(FormData),
      }),
    );

    await expect(flaglensApi.uploadProject(file)).rejects.toMatchObject({
      status: 400,
      detail: "Path traversal ('..') is not allowed in archives.",
    });

    const err = new ApiError(404, "test_results.json not found.", "http://127.0.0.1:8000/results");
    expect(isNotFoundError(err)).toBe(true);
    expect(getErrorMessage(err)).toBe("test_results.json not found.");
  });

  it("calls /jobs/analyze, /jobs/{id}, /jobs/{id}/results and transforms job results", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            job_id: "job_20261223_abc12345",
            project_id: "proj_1",
            status: "queued",
            stage: "queued",
            attempt: 0,
            created_at: "2026-12-23T10:00:00Z",
            updated_at: "2026-12-23T10:00:00Z",
            started_at: null,
            completed_at: null,
            error: null,
            deduplicated: false,
            status_url: "/jobs/job_20261223_abc12345",
          }),
          { status: 202, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            job_id: "job_20261223_abc12345",
            project_id: "proj_1",
            status: "succeeded",
            stage: "completed",
            attempt: 1,
            created_at: "2026-12-23T10:00:00Z",
            updated_at: "2026-12-23T10:00:05Z",
            started_at: "2026-12-23T10:00:01Z",
            completed_at: "2026-12-23T10:00:05Z",
            error: null,
            deduplicated: false,
            status_url: "/jobs/job_20261223_abc12345",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "analyzed",
            job_id: "job_20261223_abc12345",
            project_id: "proj_1",
            project_name: "Async App",
            source_type: "uploaded",
            source_dir: "workspace://proj_1/source",
            static_analysis_status: "Completed",
            runtime_verification_status: "Not Executed",
            flags_discovered: 2,
            flags: ["FLAG_A", "FLAG_B"],
            graph: { nodes: 6, edges: 5, shared_variables: 1 },
            risks: { high: 1, medium: 0, low: 0, test_candidates: 1 },
            warnings: [],
            evaluation: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const created = await flaglensApi.createAnalyzeJob({
      projectId: "proj_1",
      idempotencyKey: "key_1",
    });
    expect(created.job_id).toBe("job_20261223_abc12345");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/jobs/analyze?project_id=proj_1",
      expect.objectContaining({ method: "POST" }),
    );

    const polled = await flaglensApi.getJobStatus(created.job_id, { projectId: "proj_1" });
    expect(polled.status).toBe("succeeded");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8000/jobs/job_20261223_abc12345?project_id=proj_1",
      expect.anything(),
    );

    const rawResults = await flaglensApi.getJobResults(created.job_id, { projectId: "proj_1" });
    const transformed = transformJobResultsToAnalyzeResponse(rawResults);
    expect(transformed.flags_discovered).toBe(2);
    expect(transformed.graph.nodes).toBe(6);
    expect(transformed.risks.high).toBe(1);
    expect("job_id" in transformed).toBe(false);

    expect(
      formatAsyncJobErrorMessage(
        new ApiError(
          503,
          "Analysis queue is currently unavailable.",
          "http://127.0.0.1:8000/jobs/analyze",
        ),
      ),
    ).toContain("HTTP 503");
  });
});
